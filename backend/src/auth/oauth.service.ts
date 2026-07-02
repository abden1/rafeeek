import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { TokensService } from "./tokens.service";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { randomUUID } from "crypto";
import { OauthProviderType, User } from "@prisma/client";

const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const APPLE_JWKS = createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys"));

interface OauthProfile {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

@Injectable()
export class OauthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokensService,
  ) {}

  private googleAudiences(): string[] {
    return (process.env.GOOGLE_CLIENT_IDS || "").split(",").map((s) => s.trim()).filter(Boolean);
  }

  private async verifyGoogle(idToken: string): Promise<OauthProfile> {
    const audience = this.googleAudiences();
    if (audience.length === 0) throw new UnauthorizedException("Google sign-in is not configured on the server");
    try {
      const { payload } = await jwtVerify(idToken, GOOGLE_JWKS, {
        issuer: ["https://accounts.google.com", "accounts.google.com"],
        audience,
      });
      const p: any = payload;
      return { sub: String(p.sub), email: (p.email || "").toLowerCase(), name: p.name || p.email || "Rafeek User", picture: p.picture };
    } catch {
      throw new UnauthorizedException("Invalid Google token");
    }
  }

  private async verifyApple(identityToken: string): Promise<OauthProfile> {
    const aud = process.env.APPLE_CLIENT_ID || "";
    if (!aud) throw new UnauthorizedException("Apple sign-in is not configured on the server");
    try {
      const { payload } = await jwtVerify(identityToken, APPLE_JWKS, { issuer: "https://appleid.apple.com", audience: aud });
      const p: any = payload;
      return { sub: String(p.sub), email: (p.email || "").toLowerCase(), name: p.email || "Rafeek User" };
    } catch {
      throw new UnauthorizedException("Invalid Apple token");
    }
  }

  async googleLogin(idToken: string, deviceInfo?: string, ip?: string) {
    const profile = await this.verifyGoogle(idToken);
    return this.resolveAndIssue(OauthProviderType.google, profile, deviceInfo, ip);
  }

  async appleLogin(identityToken: string, fullName: string | undefined, deviceInfo?: string, ip?: string) {
    const profile = await this.verifyApple(identityToken);
    return this.resolveAndIssue(OauthProviderType.apple, profile, deviceInfo, ip, fullName);
  }

  private async uniqueUsername(email: string, name: string): Promise<string> {
    let base = (email ? email.split("@")[0] : name || "user").toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (base.length < 3) base = "user" + base;
    let candidate = base;
    for (let i = 0; i < 5; i++) {
      const exists = await this.prisma.user.findUnique({ where: { username: candidate } });
      if (!exists) return candidate;
      candidate = base + String(Math.floor(Math.random()*10000));
    }
    return base + randomUUID().slice(0, 6);
  }

  private sanitize(user: User) {
    const { passwordHash, ...safe } = user as any;
    return safe;
  }

  private async resolveAndIssue(provider: OauthProviderType, profile: OauthProfile, deviceInfo?: string, ip?: string, fullName?: string) {
    const link = await this.prisma.oauthProvider.findUnique({
      where: { provider_providerUserId: { provider, providerUserId: profile.sub } },
    });
    let user: User | null = null;
    if (link) user = await this.prisma.user.findUnique({ where: { id: link.userId } });
    if (!user && profile.email) user = await this.prisma.user.findFirst({ where: { email: profile.email, deletedAt: null } });

    if (!user) {
      const username = await this.uniqueUsername(profile.email, profile.name);
      user = await this.prisma.user.create({
        data: {
          email: profile.email || profile.sub + "@" + provider + ".rafeek.app",
          username,
          fullName: fullName || profile.name || "Rafeek User",
          role: "customer",
          accountStatus: "active",
          kycStatus: "not_submitted",
          emailVerified: !!profile.email,
          profilePhotoUrl: profile.picture || null,
          referralCode: randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase(),
          pointsBalance: { create: {} },
          preference: { create: {} },
        },
      });
    }

    if (!link) {
      await this.prisma.oauthProvider.create({ data: { userId: user.id, provider, providerUserId: profile.sub } });
    }

    const pair = await this.tokens.issue(user, deviceInfo, ip);
    return { user: this.sanitize(user), ...pair };
  }
}
import { Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { createHash, randomUUID } from "crypto";
import { User } from "@prisma/client";

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

const REFRESH_TTL_MS = 604800000;

@Injectable()
export class TokensService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  private sha(value: string): string {
    return createHash("sha256").update(value).digest("hex");
  }

  private async signAccess(user: Pick<User, "id" | "role" | "email" | "plan">): Promise<string> {
    return this.jwt.signAsync(
      { sub: user.id, role: user.role, email: user.email, plan: user.plan },
      {
        secret: this.config.get<string>("jwt.accessSecret"),
        expiresIn: this.config.get<string>("jwt.accessTtl") || "15m",
      },
    );
  }

  private async signRefresh(userId: string, sid: string): Promise<string> {
    return this.jwt.signAsync(
      { sub: userId, sid },
      {
        secret: this.config.get<string>("jwt.refreshSecret"),
        expiresIn: this.config.get<string>("jwt.refreshTtl") || "7d",
      },
    );
  }

  async issue(user: User, deviceInfo?: string, ip?: string): Promise<TokenPair> {
    const sid = randomUUID();
    const accessToken = await this.signAccess(user);
    const refreshToken = await this.signRefresh(user.id, sid);
    await this.prisma.session.create({
      data: {
        id: sid,
        userId: user.id,
        refreshHash: this.sha(refreshToken),
        deviceInfo: deviceInfo || null,
        ipAddress: ip || null,
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });
    return { accessToken, refreshToken };
  }

  async rotate(refreshToken: string): Promise<TokenPair> {
    let payload: { sub: string; sid: string };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, {
        secret: this.config.get<string>("jwt.refreshSecret"),
      });
    } catch {
      throw new UnauthorizedException("Invalid refresh token");
    }

    const session = await this.prisma.session.findUnique({ where: { id: payload.sid } });
    if (!session || !session.isActive || session.expiresAt < new Date()) {
      throw new UnauthorizedException("Session expired. Please log in again.");
    }
    if (session.refreshHash !== this.sha(refreshToken)) {
      await this.prisma.session.update({ where: { id: session.id }, data: { isActive: false } });
      throw new UnauthorizedException("Refresh token reuse detected. Session revoked.");
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.deletedAt) throw new UnauthorizedException("Account not found");

    const newRefresh = await this.signRefresh(user.id, session.id);
    const accessToken = await this.signAccess(user);
    await this.prisma.session.update({
      where: { id: session.id },
      data: { refreshHash: this.sha(newRefresh), lastUsedAt: new Date(), expiresAt: new Date(Date.now() + REFRESH_TTL_MS) },
    });
    return { accessToken, refreshToken: newRefresh };
  }

  async revoke(refreshToken: string): Promise<void> {
    try {
      const payload: { sid: string } = await this.jwt.verifyAsync(refreshToken, {
        secret: this.config.get<string>("jwt.refreshSecret"),
      });
      await this.prisma.session.updateMany({ where: { id: payload.sid }, data: { isActive: false } });
    } catch {
      return;
    }
  }

  async revokeAll(userId: string): Promise<void> {
    await this.prisma.session.updateMany({ where: { userId }, data: { isActive: false } });
  }

  signResetToken(userId: string): Promise<string> {
    return this.jwt.signAsync(
      { sub: userId, purpose: "password_reset" },
      { secret: this.config.get<string>("jwt.accessSecret"), expiresIn: "15m" },
    );
  }

  async verifyResetToken(token: string): Promise<string> {
    try {
      const payload: { sub: string; purpose: string } = await this.jwt.verifyAsync(token, {
        secret: this.config.get<string>("jwt.accessSecret"),
      });
      if (payload.purpose !== "password_reset") throw new Error("bad purpose");
      return payload.sub;
    } catch {
      throw new UnauthorizedException("Invalid or expired reset token");
    }
  }
}
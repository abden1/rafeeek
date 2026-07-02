import { BadRequestException, ConflictException, Injectable, Logger, UnauthorizedException, HttpException, HttpStatus } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { MailService } from "../mail/mail.service";
import { RedisService } from "../redis/redis.service";
import { TokensService } from "./tokens.service";
import { OtpService } from "./otp.service";
import { SignupDto, LoginDto, ForgotPasswordDto, VerifyOtpDto, ResetPasswordDto, VerifyEmailDto } from "./dto/auth.dto";
import { OtpType, User, UserRole, EmployeeType } from "@prisma/client";
import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";

const PASSWORD_SALT_ROUNDS = 12;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly redis: RedisService,
    private readonly tokens: TokensService,
    private readonly otp: OtpService,
    private readonly config: ConfigService,
  ) {}

  private sanitize(user: User) {
    const { passwordHash, ...safe } = user as any;
    return safe;
  }

  private async findByIdentifier(identifier: string): Promise<User | null> {
    const id = identifier.trim();
    return this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [{ email: id.toLowerCase() }, { username: id }],
      },
    });
  }

  async signup(dto: SignupDto, deviceInfo?: string, ip?: string) {
    const email = dto.email.toLowerCase().trim();
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { username: dto.username }, ...(dto.phoneNumber ? [{ phoneNumber: dto.phoneNumber }] : [])] },
    });
    if (existing) {
      if (existing.email === email) throw new ConflictException("Email already registered");
      if (existing.username === dto.username) throw new ConflictException("Username already taken");
      throw new ConflictException("Phone number already registered");
    }

    const role = (dto.role as UserRole) || UserRole.customer;
    const employeeType =
      role === UserRole.driver ? EmployeeType.driver : role === UserRole.mechanic ? EmployeeType.mechanic : null;
    const passwordHash = await bcrypt.hash(dto.password, PASSWORD_SALT_ROUNDS);
    const referralCode = randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();

    const user = await this.prisma.user.create({
      data: {
        email,
        username: dto.username,
        fullName: dto.fullName,
        phoneNumber: dto.phoneNumber || null,
        passwordHash,
        role,
        employeeType,
        accountStatus: "pending",
        kycStatus: "not_submitted",
        referralCode,
        pointsBalance: { create: {} },
        preference: { create: {} },
      },
    });

    const code = await this.otp.createOtp(user.id, OtpType.email_verification);
    await this.mail.sendOtp(email, code, "email verification");

    const pair = await this.tokens.issue(user, deviceInfo, ip);
    return { user: this.sanitize(user), ...pair };
  }

  async login(dto: LoginDto, deviceInfo?: string, ip?: string) {
    const user = await this.findByIdentifier(dto.identifier);
    const fakeHash = "$2a$12$0000000000000000000000000000000000000000000000000000";
    const ok = user?.passwordHash
      ? await bcrypt.compare(dto.password, user.passwordHash)
      : await bcrypt.compare(dto.password, fakeHash);
    if (!user || !ok) throw new UnauthorizedException("Invalid credentials");
    if (user.accountStatus === "suspended") throw new UnauthorizedException("Account suspended. Contact support.");
    if (user.deletedAt) throw new UnauthorizedException("Account not found");

    const pair = await this.tokens.issue(user, deviceInfo, ip);
    return { user: this.sanitize(user), ...pair };
  }

  async refresh(refreshToken: string) {
    return this.tokens.rotate(refreshToken);
  }

  async logout(refreshToken: string) {
    await this.tokens.revoke(refreshToken);
    return { success: true };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.toLowerCase().trim();
    const rateKey = "otp:forgot:" + email;
    const count = await this.redis.incrWithTtl(rateKey, 3600);
    if (count > 5) {
      throw new HttpException("Too many reset requests. Try again later.", HttpStatus.TOO_MANY_REQUESTS);
    }

    const user = await this.prisma.user.findFirst({ where: { email, deletedAt: null } });
    if (user) {
      const code = await this.otp.createOtp(user.id, OtpType.password_reset);
      await this.mail.sendOtp(email, code, "password reset");
    }
    return { message: "If that email exists, a verification code has been sent." };
  }

  async verifyResetOtp(dto: VerifyOtpDto) {
    const email = dto.email.toLowerCase().trim();
    const user = await this.prisma.user.findFirst({ where: { email, deletedAt: null } });
    if (!user) throw new BadRequestException("Invalid code.");
    await this.otp.verifyOtp(user.id, OtpType.password_reset, dto.code);
    const resetToken = await this.tokens.signResetToken(user.id);
    return { resetToken };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const userId = await this.tokens.verifyResetToken(dto.resetToken);
    const passwordHash = await bcrypt.hash(dto.newPassword, PASSWORD_SALT_ROUNDS);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    await this.tokens.revokeAll(userId);
    return { message: "Password updated. Please log in with your new password." };
  }

  async verifyEmail(dto: VerifyEmailDto) {
    const email = dto.email.toLowerCase().trim();
    const user = await this.prisma.user.findFirst({ where: { email, deletedAt: null } });
    if (!user) throw new BadRequestException("Invalid code.");
    await this.otp.verifyOtp(user.id, OtpType.email_verification, dto.code);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, accountStatus: user.accountStatus === "pending" ? "active" : user.accountStatus },
    });
    return { message: "Email verified." };
  }

  async resendVerification(email: string) {
    const e = email.toLowerCase().trim();
    const user = await this.prisma.user.findFirst({ where: { email: e, deletedAt: null } });
    if (user && !user.emailVerified) {
      const code = await this.otp.createOtp(user.id, OtpType.email_verification);
      await this.mail.sendOtp(e, code, "email verification");
    }
    return { message: "If eligible, a new code has been sent." };
  }
}
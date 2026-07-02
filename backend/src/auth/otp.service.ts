import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { OtpType } from "@prisma/client";
import { randomInt } from "crypto";
import bcrypt from "bcryptjs";

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async createOtp(userId: string, type: OtpType): Promise<string> {
    const code = String(randomInt(0, 1000000)).padStart(6, "0");
    const hash = await bcrypt.hash(code, 10);
    const ttlMinutes = this.config.get<number>("otp.ttlMinutes") || 10;
    const expiresAt = new Date(Date.now() + ttlMinutes*60000);

    await this.prisma.otpRequest.updateMany({
      where: { userId, otpType: type, isUsed: false },
      data: { isUsed: true },
    });

    await this.prisma.otpRequest.create({
      data: { userId, otpType: type, otpHash: hash, expiresAt },
    });

    return code;
  }

  async verifyOtp(userId: string, type: OtpType, code: string): Promise<boolean> {
    const maxAttempts = this.config.get<number>("otp.maxAttempts") || 5;
    const otp = await this.prisma.otpRequest.findFirst({
      where: { userId, otpType: type, isUsed: false },
      orderBy: { createdAt: "desc" },
    });

    if (!otp) throw new BadRequestException("No active code. Please request a new one.");
    if (otp.expiresAt < new Date()) throw new BadRequestException("Code expired. Please request a new one.");
    if (otp.attempts >= maxAttempts) {
      await this.prisma.otpRequest.update({ where: { id: otp.id }, data: { isUsed: true } });
      throw new BadRequestException("Too many attempts. Please request a new code.");
    }

    const matches = await bcrypt.compare(code, otp.otpHash);
    if (!matches) {
      await this.prisma.otpRequest.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      throw new BadRequestException("Invalid code.");
    }

    await this.prisma.otpRequest.update({ where: { id: otp.id }, data: { isUsed: true } });
    return true;
  }
}
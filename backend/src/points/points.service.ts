import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { PointsTxnType } from "@prisma/client";

@Injectable()
export class PointsService {
  constructor(private readonly prisma: PrismaService) {}

  async getBalance(userId: string) {
    const bal = await this.prisma.pointsBalance.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
    return bal;
  }

  async record(userId: string, type: PointsTxnType, points: number, reason?: string, referenceId?: string) {
    return this.prisma.$transaction(async (tx) => {
      const bal = await tx.pointsBalance.upsert({ where: { userId }, create: { userId }, update: {} });
      const delta = type === PointsTxnType.redeem ? -Math.abs(points) : Math.abs(points);
      const newBalance = bal.currentBalance + delta;
      if (newBalance < 0) throw new BadRequestException("Insufficient points balance");
      await tx.pointsLedger.create({
        data: { userId, transactionType: type, points: delta, balanceAfter: newBalance, reason: reason || null, referenceId: referenceId || null },
      });
      const lifetimeEarned = delta > 0 ? bal.lifetimeEarned + delta : bal.lifetimeEarned;
      await tx.pointsBalance.update({ where: { userId }, data: { currentBalance: newBalance, lifetimeEarned } });
      return { currentBalance: newBalance };
    });
  }

  earn(userId: string, points: number, reason?: string, referenceId?: string) {
    return this.record(userId, PointsTxnType.earn, points, reason, referenceId);
  }

  redeem(userId: string, points: number, reason?: string, referenceId?: string) {
    return this.record(userId, PointsTxnType.redeem, points, reason, referenceId);
  }

  async getLedger(userId: string) {
    return this.prisma.pointsLedger.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 100 });
  }

  async listRewards() {
    return this.prisma.rewardsCatalog.findMany({ where: { isActive: true }, orderBy: { pointsCost: "asc" } });
  }

  async redeemReward(userId: string, rewardId: string) {
    const reward = await this.prisma.rewardsCatalog.findUnique({ where: { id: rewardId } });
    if (!reward || !reward.isActive) throw new NotFoundException("Reward not found");
    await this.redeem(userId, reward.pointsCost, "Redeemed: " + reward.nameEn, rewardId);
    const code = "RFK-" + Math.random().toString(36).slice(2, 8).toUpperCase();
    return { success: true, voucherCode: code, reward: reward.nameEn };
  }
}
import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import { NotificationType, NotificationChannel, Prisma } from "@prisma/client";

export interface CreateNotificationInput {
  type: NotificationType | string;
  title: string;
  body: string;
  data?: Record<string, any>;
  channel?: NotificationChannel | string;
}

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async create(userId: string, input: CreateNotificationInput) {
    const notification = await this.prisma.notification.create({
      data: {
        userId,
        type: input.type as NotificationType,
        channel: (input.channel as NotificationChannel) || "in_app",
        title: input.title,
        body: input.body,
        data: (input.data as Prisma.InputJsonValue) ?? Prisma.JsonNull,
      },
    });
    this.realtime.emitToUser(userId, "notification", notification);
    await this.sendPush(userId, input.title, input.body, input.data);
    return notification;
  }

  async sendPush(userId: string, title: string, body: string, data?: Record<string, any>) {
    const tokens = await this.prisma.pushToken.findMany({ where: { userId } });
    const expoTokens = tokens.filter((t) => t.token.startsWith("ExponentPushToken") || t.token.startsWith("ExpoPushToken"));
    if (expoTokens.length === 0) {
      this.logger.log("[PUSH] " + userId + ": " + title + " - " + body + " (no expo tokens registered)");
      return;
    }
    const messages = expoTokens.map((t) => ({ to: t.token, title, body, data: data || {}, sound: "default", priority: "high" }));
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(messages),
      });
      if (!res.ok) this.logger.warn("Expo push returned " + res.status);
    } catch (e) {
      this.logger.warn("Expo push failed: " + (e as Error).message);
    }
  }

  async list(userId: string) {
    return this.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50 });
  }

  async unreadCount(userId: string) {
    const count = await this.prisma.notification.count({ where: { userId, isRead: false } });
    return { count };
  }

  async markRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({ where: { id, userId }, data: { isRead: true } });
    return { success: true };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true } });
    return { success: true };
  }
}
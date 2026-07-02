import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PointsService } from "../points/points.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import { haversineKm } from "../common/geo.util";
import { CreateRoadHelpDto } from "./roadhelp.dto";

const COMMUNITY_HELP_POINTS = 30;

@Injectable()
export class RoadHelpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly points: PointsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private async serviceTypeId(): Promise<string> {
    let st = await this.prisma.serviceType.findUnique({ where: { key: "road_help" } });
    if (!st) {
      st = await this.prisma.serviceType.create({
        data: { key: "road_help", nameEn: "Road Help", nameAr: "مساعدة على الطريق", basePrice: 0, pricePerKm: 0 },
      });
    }
    return st.id;
  }

  async create(userId: string, dto: CreateRoadHelpDto) {
    const stId = await this.serviceTypeId();
    const order = await this.prisma.serviceOrder.create({
      data: {
        customerId: userId,
        serviceTypeId: stId,
        orderStatus: "searching",
        priority: "normal",
        originLatitude: dto.latitude,
        originLongitude: dto.longitude,
        originAddress: dto.address || null,
        notes: dto.note || null,
      },
    });
    await this.prisma.orderStatusHistory.create({
      data: { orderId: order.id, toStatus: "searching", changedBy: userId, note: "Road help requested" },
    });
    return order;
  }

  async nearby(userId: string, lat: number, lng: number, radiusKm = 15) {
    const stId = await this.serviceTypeId();
    const orders = await this.prisma.serviceOrder.findMany({
      where: { serviceTypeId: stId, orderStatus: "searching", customerId: { not: userId } },
      include: { customer: { select: { fullName: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return orders
      .map((o) => {
        const d = haversineKm(lat, lng, Number(o.originLatitude), Number(o.originLongitude));
        return {
          id: o.id,
          requester: o.customer.fullName.split(" ")[0],
          note: o.notes,
          address: o.originAddress,
          distanceKm: Math.round(d*10)/10,
          latitude: Number(o.originLatitude),
          longitude: Number(o.originLongitude),
          createdAt: o.createdAt,
        };
      })
      .filter((o) => o.distanceKm <= radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }

  async offer(orderId: string, helperId: string) {
    const order = await this.prisma.serviceOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException("Request not found");
    if (order.customerId === helperId) throw new BadRequestException("You cannot help your own request");
    const result = await this.prisma.serviceOrder.updateMany({
      where: { id: orderId, orderStatus: "searching" },
      data: { orderStatus: "accepted", employeeId: helperId, acceptedAt: new Date() },
    });
    if (result.count === 0) throw new ConflictException("Someone is already helping with this request");
    await this.prisma.orderStatusHistory.create({
      data: { orderId, fromStatus: "searching", toStatus: "accepted", changedBy: helperId, note: "Community help offered" },
    });
    const helper = await this.prisma.user.findUnique({ where: { id: helperId } });
    this.realtime.emitToOrder(orderId, "order:accepted", { orderId, employeeId: helperId });
    this.realtime.emitToUser(order.customerId, "order:accepted", { orderId, employeeId: helperId });
    await this.notifications.create(order.customerId, {
      type: "order",
      title: "Someone is coming to help",
      body: (helper?.fullName.split(" ")[0] || "A neighbor") + " offered to help with your road request.",
      data: { orderId },
    });
    return { success: true };
  }

  async complete(orderId: string, userId: string) {
    const order = await this.prisma.serviceOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException("Request not found");
    if (order.customerId !== userId && order.employeeId !== userId) throw new ForbiddenException("Not your request");
    await this.prisma.serviceOrder.update({ where: { id: orderId }, data: { orderStatus: "completed", completedAt: new Date() } });
    if (order.employeeId) {
      await this.points.earn(order.employeeId, COMMUNITY_HELP_POINTS, "Community road help", orderId);
    }
    this.realtime.emitToOrder(orderId, "order:status", { orderId, status: "completed" });
    return { success: true };
  }

  async cancel(orderId: string, userId: string) {
    const order = await this.prisma.serviceOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException("Request not found");
    if (order.customerId !== userId) throw new ForbiddenException("Not your request");
    await this.prisma.serviceOrder.update({ where: { id: orderId }, data: { orderStatus: "cancelled", cancelledAt: new Date() } });
    return { success: true };
  }

  async mine(userId: string) {
    const stId = await this.serviceTypeId();
    return this.prisma.serviceOrder.findMany({
      where: { serviceTypeId: stId, OR: [{ customerId: userId }, { employeeId: userId }] },
      include: { customer: { select: { fullName: true } }, employee: { select: { fullName: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
  }
}
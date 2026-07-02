import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { LocationService } from "../location/location.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PointsService } from "../points/points.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import { haversineKm, etaMinutes } from "../common/geo.util";
import { CreateOrderDto, UpdateStatusDto, RateOrderDto } from "./dto/orders.dto";
import { OrderStatus } from "@prisma/client";

const EMPLOYEE_FOR_SERVICE: Record<string, "driver" | "mechanic"> = {
  mechanic: "mechanic",
  tow: "driver",
  road_help: "driver",
  tow_fix: "driver",
};

const TRANSITIONS: Record<string, string[]> = {
  accepted: ["en_route", "cancelled"],
  en_route: ["arrived", "cancelled"],
  arrived: ["in_progress", "cancelled"],
  in_progress: ["completed", "cancelled"],
};

const ORDER_COMPLETE_POINTS = 10;
const ROAD_HELP_POINTS = 25;
const DISPATCH_RADIUS_KM = 15;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly location: LocationService,
    private readonly notifications: NotificationsService,
    private readonly points: PointsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private estimatePrice(base: number, perKm: number, distanceKm: number): number {
    return Math.round(base + perKm*distanceKm);
  }

  private async history(orderId: string, from: OrderStatus | null, to: OrderStatus, changedBy?: string, note?: string) {
    await this.prisma.orderStatusHistory.create({
      data: { orderId, fromStatus: from || undefined, toStatus: to, changedBy: changedBy || null, note: note || null },
    });
  }

  async create(customerId: string, dto: CreateOrderDto) {
    const service = await this.prisma.serviceType.findUnique({ where: { key: dto.serviceTypeKey } });
    if (!service) throw new BadRequestException("Unknown service type");

    if (dto.serviceTypeKey === "tow_fix" && (dto.destLatitude == null || dto.destLongitude == null)) {
      const mechs = await this.location.nearbyEmployees(dto.originLatitude, dto.originLongitude, 50, "mechanic");
      if (mechs.length > 0) {
        dto.destLatitude = mechs[0].latitude;
        dto.destLongitude = mechs[0].longitude;
        dto.destAddress = "Nearest mechanic workshop";
      }
    }

    let distanceKm = 0;
    if (dto.destLatitude != null && dto.destLongitude != null) {
      distanceKm = haversineKm(dto.originLatitude, dto.originLongitude, dto.destLatitude, dto.destLongitude);
    }
    const estimatedPrice = this.estimatePrice(Number(service.basePrice), Number(service.pricePerKm), distanceKm);

    const order = await this.prisma.serviceOrder.create({
      data: {
        customerId,
        serviceTypeId: service.id,
        vehicleId: dto.vehicleId || null,
        orderStatus: "searching",
        priority: "normal",
        originLatitude: dto.originLatitude,
        originLongitude: dto.originLongitude,
        originAddress: dto.originAddress || null,
        destLatitude: dto.destLatitude ?? null,
        destLongitude: dto.destLongitude ?? null,
        destAddress: dto.destAddress || null,
        distanceKm: Math.round(distanceKm*10)/10,
        estimatedPrice,
        notes: dto.notes || null,
        searchRadiusKm: DISPATCH_RADIUS_KM,
      },
      include: { serviceType: true },
    });

    await this.history(order.id, null, "searching", customerId, "Order created");
    await this.dispatch(order.id, dto.serviceTypeKey, dto.originLatitude, dto.originLongitude);
    return order;
  }

  private async dispatch(orderId: string, serviceKey: string, lat: number, lng: number) {
    const empType = EMPLOYEE_FOR_SERVICE[serviceKey];
    const candidates = await this.location.nearbyEmployees(lat, lng, DISPATCH_RADIUS_KM, empType);
    this.logger.log("Dispatching order " + orderId + " to " + candidates.length + " employees");
    for (const c of candidates) {
      this.realtime.emitToUser(c.id, "order:new", { orderId, serviceKey, distanceKm: c.distanceKm });
      await this.notifications.create(c.id, {
        type: "order",
        title: "New service request nearby",
        body: "A " + serviceKey.replace("_", " ") + " request is " + c.distanceKm + " km away.",
        data: { orderId },
      });
    }
  }

  async incoming(employeeId: string) {
    const emp = await this.prisma.user.findUnique({ where: { id: employeeId } });
    if (!emp || (emp.role !== "driver" && emp.role !== "mechanic")) throw new ForbiddenException("Employees only");
    if (!emp.isOnline || emp.lastLat == null || emp.lastLng == null) return [];

    const orders = await this.prisma.serviceOrder.findMany({
      where: { orderStatus: "searching", priority: "normal" },
      include: { serviceType: true, customer: { select: { fullName: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return orders
      .filter((o) => EMPLOYEE_FOR_SERVICE[o.serviceType.key] === emp.role)
      .map((o) => {
        const d = haversineKm(Number(emp.lastLat), Number(emp.lastLng), Number(o.originLatitude), Number(o.originLongitude));
        return {
          id: o.id,
          serviceKey: o.serviceType.key,
          serviceName: o.serviceType.nameEn,
          customerName: o.customer.fullName.split(" ")[0],
          originAddress: o.originAddress,
          distanceKm: Math.round(d*10)/10,
          etaMinutes: etaMinutes(d),
          estimatedPrice: Number(o.estimatedPrice),
          createdAt: o.createdAt,
        };
      })
      .filter((o) => o.distanceKm <= DISPATCH_RADIUS_KM)
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }

  async accept(orderId: string, employeeId: string) {
    const emp = await this.prisma.user.findUnique({ where: { id: employeeId } });
    if (!emp || (emp.role !== "driver" && emp.role !== "mechanic")) throw new ForbiddenException("Employees only");
    if (emp.kycStatus !== "approved") throw new ForbiddenException("Complete KYC verification first");

    const result = await this.prisma.serviceOrder.updateMany({
      where: { id: orderId, orderStatus: "searching" },
      data: { orderStatus: "accepted", employeeId, acceptedAt: new Date() },
    });
    if (result.count === 0) throw new ConflictException("This order was already taken or cancelled");

    await this.history(orderId, "searching", "accepted", employeeId, "Employee accepted");
    const order = await this.prisma.serviceOrder.findUnique({ where: { id: orderId }, include: { serviceType: true } });
    if (order) {
      const eta = order.distanceKm ? etaMinutes(Number(order.distanceKm)) : 10;
      this.realtime.emitToOrder(orderId, "order:accepted", { orderId, employeeId, etaMinutes: eta });
      await this.notifications.create(order.customerId, {
        type: "order",
        title: "Provider on the way",
        body: emp.fullName.split(" ")[0] + " accepted your request. ETA about " + eta + " min.",
        data: { orderId },
      });
    }
    return order;
  }

  async decline(orderId: string, employeeId: string) {
    await this.history(orderId, "searching", "searching", employeeId, "Employee declined");
    return { success: true };
  }

  async updateStatus(orderId: string, employeeId: string, dto: UpdateStatusDto) {
    const order = await this.prisma.serviceOrder.findUnique({ where: { id: orderId }, include: { serviceType: true } });
    if (!order) throw new NotFoundException("Order not found");
    if (order.employeeId !== employeeId) throw new ForbiddenException("Not your order");

    const allowed = TRANSITIONS[order.orderStatus] || [];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException("Cannot move from " + order.orderStatus + " to " + dto.status);
    }

    const data: any = { orderStatus: dto.status };
    if (dto.status === "arrived") data.arrivedAt = new Date();
    if (dto.status === "completed") {
      data.completedAt = new Date();
      data.finalPrice = order.estimatedPrice;
    }

    await this.prisma.serviceOrder.update({ where: { id: orderId }, data });
    await this.history(orderId, order.orderStatus, dto.status as OrderStatus, employeeId);
    this.realtime.emitToOrder(orderId, "order:status", { orderId, status: dto.status });
    await this.notifications.create(order.customerId, {
      type: "order",
      title: "Order update",
      body: "Your service is now: " + dto.status.replace("_", " "),
      data: { orderId },
    });

    if (dto.status === "completed") {
      await this.points.earn(order.customerId, ORDER_COMPLETE_POINTS, "Order completed", orderId);
      if (order.serviceType.key === "road_help" && order.employeeId) {
        await this.points.earn(order.employeeId, ROAD_HELP_POINTS, "Road help provided", orderId);
      }
    }
    return this.prisma.serviceOrder.findUnique({ where: { id: orderId } });
  }

  async cancel(orderId: string, userId: string, reason?: string) {
    const order = await this.prisma.serviceOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException("Order not found");
    if (order.customerId !== userId && order.employeeId !== userId) throw new ForbiddenException("Not your order");
    if (["completed", "cancelled"].includes(order.orderStatus)) throw new BadRequestException("Order already finished");

    await this.prisma.serviceOrder.update({
      where: { id: orderId },
      data: { orderStatus: "cancelled", cancelledAt: new Date(), cancelReason: reason || null },
    });
    await this.history(orderId, order.orderStatus, "cancelled", userId, reason);
    this.realtime.emitToOrder(orderId, "order:status", { orderId, status: "cancelled" });
    const notifyUser = userId === order.customerId ? order.employeeId : order.customerId;
    if (notifyUser) {
      await this.notifications.create(notifyUser, { type: "order", title: "Order cancelled", body: reason || "The order was cancelled.", data: { orderId } });
    }
    return { success: true };
  }

  async getOrder(orderId: string, userId: string) {
    const order = await this.prisma.serviceOrder.findUnique({
      where: { id: orderId },
      include: {
        serviceType: true,
        statusHistory: { orderBy: { createdAt: "asc" } },
        employee: { select: { id: true, fullName: true, avgRating: true, lastLat: true, lastLng: true, employeeType: true } },
        customer: { select: { id: true, fullName: true } },
      },
    });
    if (!order) throw new NotFoundException("Order not found");
    if (order.customerId !== userId && order.employeeId !== userId) throw new ForbiddenException("Not your order");
    return order;
  }

  async listMine(userId: string, role: string) {
    const where = role === "driver" || role === "mechanic" ? { employeeId: userId } : { customerId: userId };
    return this.prisma.serviceOrder.findMany({
      where,
      include: { serviceType: true, employee: { select: { fullName: true } }, customer: { select: { fullName: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  }

  async rate(orderId: string, raterId: string, dto: RateOrderDto) {
    const order = await this.prisma.serviceOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException("Order not found");
    if (order.orderStatus !== "completed") throw new BadRequestException("Can only rate completed orders");
    const rateeId = raterId === order.customerId ? order.employeeId : order.customerId;
    if (!rateeId) throw new BadRequestException("No counterparty to rate");

    await this.prisma.orderRating.upsert({
      where: { orderId_raterId: { orderId, raterId } },
      create: { orderId, raterId, rateeId, rating: dto.rating, comment: dto.comment || null },
      update: { rating: dto.rating, comment: dto.comment || null },
    });

    const ratings = await this.prisma.orderRating.findMany({ where: { rateeId } });
    const sum = ratings.reduce((s, r) => s + r.rating, 0);
    const avg = ratings.length > 0 ? sum/ratings.length : 0;
    await this.prisma.user.update({ where: { id: rateeId }, data: { avgRating: avg, ratingCount: ratings.length } });
    return { success: true };
  }
}
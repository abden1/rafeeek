import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { LocationService } from "../location/location.service";
import { NotificationsService } from "../notifications/notifications.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import { etaMinutes } from "../common/geo.util";
import { TriggerSosDto } from "./dto/sos.dto";

@Injectable()
export class SosService {
  private readonly logger = new Logger(SosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly location: LocationService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
    private readonly config: ConfigService,
  ) {}

  private get emergencyNumber() {
    return this.config.get<string>("sos.emergencyNumber") || "123";
  }

  async trigger(userId: string, dto: TriggerSosDto) {
    const initialRadius = this.config.get<number>("sos.initialRadiusKm") || 5;

    let tow = await this.prisma.serviceType.findUnique({ where: { key: "tow" } });
    if (!tow) {
      tow = await this.prisma.serviceType.create({
        data: { key: "tow", nameEn: "Tow Truck", nameAr: "ونش", basePrice: 200, pricePerKm: 15 },
      });
    }

    const order = await this.prisma.serviceOrder.create({
      data: {
        customerId: userId,
        serviceTypeId: tow.id,
        orderStatus: "searching",
        priority: "sos",
        originLatitude: dto.latitude,
        originLongitude: dto.longitude,
        originAddress: dto.address || null,
        notes: dto.notes || null,
        searchRadiusKm: initialRadius,
      },
    });

    const alert = await this.prisma.sosAlert.create({
      data: {
        userId,
        orderId: order.id,
        alertStatus: "dispatching",
        latitude: dto.latitude,
        longitude: dto.longitude,
        address: dto.address || null,
        notes: dto.notes || null,
      },
    });

    await this.prisma.orderStatusHistory.create({
      data: { orderId: order.id, toStatus: "searching", changedBy: userId, note: "SOS triggered" },
    });

    const notified = await this.dispatch(order.id, dto.latitude, dto.longitude, initialRadius);
    await this.notifyEmergencyContacts(userId, dto);
    this.scheduleEscalation(order.id, dto.latitude, dto.longitude);

    return {
      alertId: alert.id,
      orderId: order.id,
      notifiedProviders: notified,
      emergencyNumber: this.emergencyNumber,
      message: notified > 0 ? "Help requested. Nearby tow providers were alerted." : "Searching for providers...",
    };
  }

  private async dispatch(orderId: string, lat: number, lng: number, radiusKm: number): Promise<number> {
    const drivers = await this.location.nearbyEmployees(lat, lng, radiusKm, "driver");
    for (const d of drivers) {
      this.realtime.emitToUser(d.id, "sos:new", { orderId, latitude: lat, longitude: lng, distanceKm: d.distanceKm });
      await this.notifications.create(d.id, {
        type: "sos",
        title: "SOS EMERGENCY nearby",
        body: "A customer needs urgent help " + d.distanceKm + " km away. Tap to respond and call an ambulance.",
        data: { orderId, sos: true },
      });
    }
    this.logger.warn("SOS " + orderId + " dispatched to " + drivers.length + " drivers within " + radiusKm + "km");
    return drivers.length;
  }

  private async notifyEmergencyContacts(userId: string, dto: TriggerSosDto) {
    const contacts = await this.prisma.emergencyContact.findMany({ where: { userId } });
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { fullName: true } });
    for (const c of contacts) {
      this.logger.warn("[SOS SMS] Notify " + c.name + " (" + c.phoneNumber + "): " + (user?.fullName || "A contact") + " triggered an SOS at " + dto.latitude + "," + dto.longitude);
    }
  }

  private scheduleEscalation(orderId: string, lat: number, lng: number) {
    const expandAfter = (this.config.get<number>("sos.expandAfterSeconds") || 90)*1000;
    const expandedRadius = this.config.get<number>("sos.expandedRadiusKm") || 10;
    const fallbackAfter = (this.config.get<number>("sos.fallbackAfterSeconds") || 180)*1000;

    setTimeout(async () => {
      const order = await this.prisma.serviceOrder.findUnique({ where: { id: orderId } });
      if (order && order.orderStatus === "searching") {
        await this.prisma.serviceOrder.update({ where: { id: orderId }, data: { searchRadiusKm: expandedRadius } });
        const n = await this.dispatch(orderId, lat, lng, expandedRadius);
        this.realtime.emitToOrder(orderId, "sos:expanding", { orderId, radiusKm: expandedRadius, notifiedProviders: n });
        this.realtime.emitToUser(order.customerId, "sos:expanding", { orderId, radiusKm: expandedRadius });
      }
    }, expandAfter);

    setTimeout(async () => {
      const order = await this.prisma.serviceOrder.findUnique({ where: { id: orderId } });
      if (order && order.orderStatus === "searching") {
        await this.prisma.sosAlert.updateMany({ where: { orderId }, data: { alertStatus: "failed" } });
        this.realtime.emitToUser(order.customerId, "sos:fallback", { orderId, emergencyNumber: this.emergencyNumber });
        await this.notifications.create(order.customerId, {
          type: "sos",
          title: "No providers available",
          body: "We could not reach a provider. Please call " + this.emergencyNumber + " immediately.",
          data: { orderId },
        });
      }
    }, fallbackAfter);
  }

  async accept(orderId: string, employeeId: string) {
    const emp = await this.prisma.user.findUnique({ where: { id: employeeId } });
    if (!emp || emp.role !== "driver") throw new ForbiddenException("Only tow drivers can accept SOS");

    const result = await this.prisma.serviceOrder.updateMany({
      where: { id: orderId, orderStatus: "searching", priority: "sos" },
      data: { orderStatus: "accepted", employeeId, acceptedAt: new Date() },
    });
    if (result.count === 0) throw new ConflictException("This SOS was already accepted");

    await this.prisma.sosAlert.updateMany({ where: { orderId }, data: { alertStatus: "accepted" } });
    await this.prisma.orderStatusHistory.create({
      data: { orderId, fromStatus: "searching", toStatus: "accepted", changedBy: employeeId, note: "SOS accepted" },
    });

    const order = await this.prisma.serviceOrder.findUnique({ where: { id: orderId } });
    if (order) {
      const eta = order.distanceKm ? etaMinutes(Number(order.distanceKm)) : 8;
      this.realtime.emitToOrder(orderId, "order:accepted", { orderId, employeeId, etaMinutes: eta });
      this.realtime.emitToUser(order.customerId, "sos:accepted", { orderId, employeeId, etaMinutes: eta });
      await this.notifications.create(order.customerId, {
        type: "sos",
        title: "Help is on the way",
        body: emp.fullName.split(" ")[0] + " is coming and will call an ambulance. ETA about " + eta + " min.",
        data: { orderId },
      });
    }
    return { success: true, callAmbulance: true, emergencyNumber: this.emergencyNumber };
  }

  async markAmbulanceCalled(orderId: string, employeeId: string) {
    const order = await this.prisma.serviceOrder.findUnique({ where: { id: orderId } });
    if (!order || order.employeeId !== employeeId) throw new ForbiddenException("Not your SOS");
    await this.prisma.sosAlert.updateMany({ where: { orderId }, data: { ambulanceCalled: true } });
    if (order) {
      await this.notifications.create(order.customerId, {
        type: "sos",
        title: "Ambulance called",
        body: "An ambulance has been requested for you.",
        data: { orderId },
      });
    }
    return { success: true };
  }

  async resolve(orderId: string, userId: string) {
    const order = await this.prisma.serviceOrder.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException("Order not found");
    if (order.customerId !== userId && order.employeeId !== userId) throw new ForbiddenException("Not your SOS");
    await this.prisma.sosAlert.updateMany({ where: { orderId }, data: { alertStatus: "resolved", resolvedAt: new Date() } });
    await this.prisma.serviceOrder.update({ where: { id: orderId }, data: { orderStatus: "completed", completedAt: new Date() } });
    this.realtime.emitToOrder(orderId, "sos:resolved", { orderId });
    return { success: true };
  }

  async active(userId: string) {
    const alert = await this.prisma.sosAlert.findFirst({
      where: { userId, alertStatus: { in: ["triggered", "dispatching", "accepted"] } },
      orderBy: { createdAt: "desc" },
      include: { order: { include: { employee: { select: { fullName: true, lastLat: true, lastLng: true } } } } },
    });
    return alert;
  }
}
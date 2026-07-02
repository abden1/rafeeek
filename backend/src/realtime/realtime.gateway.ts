import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  MessageBody,
  ConnectedSocket,
} from "@nestjs/websockets";
import { Logger } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { Server, Socket } from "socket.io";
import { PrismaService } from "../prisma/prisma.service";

interface LocationPayload {
  latitude: number;
  longitude: number;
  heading?: number;
  speed?: number;
  accuracy?: number;
  orderId?: string;
}

@WebSocketGateway({ cors: { origin: true, credentials: true } })
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger("Realtime");
  private readonly userSockets = new Map<string, Set<string>>();

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const header = (client.handshake.headers["authorization"] as string) || "";
      const token = (client.handshake.auth && client.handshake.auth.token) || header.replace("Bearer ", "");
      if (!token) throw new Error("no token");
      const payload: any = await this.jwt.verifyAsync(token, { secret: this.config.get<string>("jwt.accessSecret") });
      const userId = payload.sub as string;
      client.data.userId = userId;
      client.join("user:" + userId);
      if (!this.userSockets.has(userId)) this.userSockets.set(userId, new Set());
      this.userSockets.get(userId)!.add(client.id);
      this.logger.log("Socket connected: user " + userId);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    const userId = client.data.userId as string;
    if (userId && this.userSockets.has(userId)) {
      this.userSockets.get(userId)!.delete(client.id);
    }
  }

  emitToUser(userId: string, event: string, payload: any) {
    if (this.server) this.server.to("user:" + userId).emit(event, payload);
  }

  emitToOrder(orderId: string, event: string, payload: any) {
    if (this.server) this.server.to("order:" + orderId).emit(event, payload);
  }

  @SubscribeMessage("order:subscribe")
  onOrderSubscribe(@ConnectedSocket() client: Socket, @MessageBody() body: { orderId: string }) {
    if (body && body.orderId) client.join("order:" + body.orderId);
    return { ok: true };
  }

  @SubscribeMessage("order:unsubscribe")
  onOrderUnsubscribe(@ConnectedSocket() client: Socket, @MessageBody() body: { orderId: string }) {
    if (body && body.orderId) client.leave("order:" + body.orderId);
    return { ok: true };
  }

  @SubscribeMessage("location:update")
  async onLocationUpdate(@ConnectedSocket() client: Socket, @MessageBody() body: LocationPayload) {
    const userId = client.data.userId as string;
    if (!userId || !body) return { ok: false };
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastLat: body.latitude, lastLng: body.longitude, lastLocationAt: new Date() },
    });
    await this.prisma.userLocation.create({
      data: {
        userId,
        latitude: body.latitude,
        longitude: body.longitude,
        heading: body.heading ?? null,
        speed: body.speed ?? null,
        accuracy: body.accuracy ?? null,
      },
    });
    if (body.orderId) {
      this.emitToOrder(body.orderId, "employee:location", {
        userId,
        latitude: body.latitude,
        longitude: body.longitude,
        heading: body.heading ?? null,
      });
    }
    return { ok: true };
  }
}
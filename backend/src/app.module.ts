import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule, ThrottlerGuard } from "@nestjs/throttler";
import { ScheduleModule } from "@nestjs/schedule";
import configuration from "./config/configuration";
import { PrismaModule } from "./prisma/prisma.module";
import { RedisModule } from "./redis/redis.module";
import { MailModule } from "./mail/mail.module";
import { StorageModule } from "./storage/storage.module";
import { RealtimeModule } from "./realtime/realtime.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { KycModule } from "./kyc/kyc.module";
import { LocationModule } from "./location/location.module";
import { PointsModule } from "./points/points.module";
import { OrdersModule } from "./orders/orders.module";
import { SosModule } from "./sos/sos.module";
import { AiModule } from "./ai/ai.module";
import { PaymentsModule } from "./payments/payments.module";
import { CatalogModule } from "./catalog/catalog.module";
import { UploadsModule } from "./uploads/uploads.module";
import { RoadHelpModule } from "./roadhelp/roadhelp.module";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 200 }]),
    ScheduleModule.forRoot(),
    PrismaModule,
    RedisModule,
    MailModule,
    StorageModule,
    RealtimeModule,
    NotificationsModule,
    AuthModule,
    UsersModule,
    KycModule,
    LocationModule,
    PointsModule,
    OrdersModule,
    SosModule,
    AiModule,
    PaymentsModule,
    CatalogModule,
    UploadsModule,
    RoadHelpModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
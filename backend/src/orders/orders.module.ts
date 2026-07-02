import { Module } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { OrdersController } from "./orders.controller";
import { LocationModule } from "../location/location.module";
import { PointsModule } from "../points/points.module";
import { RealtimeModule } from "../realtime/realtime.module";

@Module({
  imports: [LocationModule, PointsModule, RealtimeModule],
  providers: [OrdersService],
  controllers: [OrdersController],
  exports: [OrdersService],
})
export class OrdersModule {}
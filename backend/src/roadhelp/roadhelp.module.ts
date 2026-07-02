import { Module } from "@nestjs/common";
import { RoadHelpService } from "./roadhelp.service";
import { RoadHelpController } from "./roadhelp.controller";
import { PointsModule } from "../points/points.module";
import { RealtimeModule } from "../realtime/realtime.module";

@Module({
  imports: [PointsModule, RealtimeModule],
  providers: [RoadHelpService],
  controllers: [RoadHelpController],
})
export class RoadHelpModule {}
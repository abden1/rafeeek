import { Module } from "@nestjs/common";
import { SosService } from "./sos.service";
import { SosController } from "./sos.controller";
import { LocationModule } from "../location/location.module";
import { RealtimeModule } from "../realtime/realtime.module";

@Module({
  imports: [LocationModule, RealtimeModule],
  providers: [SosService],
  controllers: [SosController],
  exports: [SosService],
})
export class SosModule {}
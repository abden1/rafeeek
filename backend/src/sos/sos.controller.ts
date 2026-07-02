import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { SosService } from "./sos.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { TriggerSosDto } from "./dto/sos.dto";

@Controller("sos")
export class SosController {
  constructor(private readonly sos: SosService) {}

  @Post("trigger")
  trigger(@CurrentUser("id") userId: string, @Body() dto: TriggerSosDto) {
    return this.sos.trigger(userId, dto);
  }

  @Get("active")
  active(@CurrentUser("id") userId: string) {
    return this.sos.active(userId);
  }

  @Patch(":orderId/accept")
  accept(@CurrentUser("id") userId: string, @Param("orderId") orderId: string) {
    return this.sos.accept(orderId, userId);
  }

  @Patch(":orderId/ambulance-called")
  ambulance(@CurrentUser("id") userId: string, @Param("orderId") orderId: string) {
    return this.sos.markAmbulanceCalled(orderId, userId);
  }

  @Patch(":orderId/resolve")
  resolve(@CurrentUser("id") userId: string, @Param("orderId") orderId: string) {
    return this.sos.resolve(orderId, userId);
  }
}
import { Body, Controller, Get, Post, Req, Headers, HttpCode } from "@nestjs/common";
import { Request } from "express";
import { PaymentsService } from "./payments.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Public } from "../common/decorators/public.decorator";

@Controller("payments")
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post("checkout")
  checkout(@CurrentUser("id") userId: string) {
    return this.payments.createCheckout(userId);
  }

  @Get("plan")
  plan(@CurrentUser("id") userId: string) {
    return this.payments.getPlan(userId);
  }

  @Get("transactions")
  transactions(@CurrentUser("id") userId: string) {
    return this.payments.listTransactions(userId);
  }

  @Post("dev/grant-pro")
  devGrant(@CurrentUser("id") userId: string) {
    return this.payments.devGrantPro(userId);
  }

  @Public()
  @Post("webhook")
  @HttpCode(200)
  webhook(@Req() req: Request, @Headers("stripe-signature") signature: string) {
    const raw = (req as any).rawBody as Buffer;
    return this.payments.handleWebhook(raw, signature);
  }
}
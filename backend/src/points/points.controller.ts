import { Controller, Get, Param, Post } from "@nestjs/common";
import { PointsService } from "./points.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";

@Controller()
export class PointsController {
  constructor(private readonly points: PointsService) {}

  @Get("points/balance")
  balance(@CurrentUser("id") userId: string) {
    return this.points.getBalance(userId);
  }

  @Get("points/ledger")
  ledger(@CurrentUser("id") userId: string) {
    return this.points.getLedger(userId);
  }

  @Get("rewards")
  rewards() {
    return this.points.listRewards();
  }

  @Post("rewards/:id/redeem")
  redeem(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.points.redeemReward(userId, id);
  }
}
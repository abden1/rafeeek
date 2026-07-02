import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { CreateOrderDto, UpdateStatusDto, CancelOrderDto, RateOrderDto } from "./dto/orders.dto";

@Controller("orders")
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  create(@CurrentUser("id") userId: string, @Body() dto: CreateOrderDto) {
    return this.orders.create(userId, dto);
  }

  @Get("incoming")
  incoming(@CurrentUser("id") userId: string) {
    return this.orders.incoming(userId);
  }

  @Get("mine")
  mine(@CurrentUser() user: any) {
    return this.orders.listMine(user.id, user.role);
  }

  @Get(":id")
  get(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.orders.getOrder(id, userId);
  }

  @Patch(":id/accept")
  accept(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.orders.accept(id, userId);
  }

  @Patch(":id/decline")
  decline(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.orders.decline(id, userId);
  }

  @Patch(":id/status")
  status(@CurrentUser("id") userId: string, @Param("id") id: string, @Body() dto: UpdateStatusDto) {
    return this.orders.updateStatus(id, userId, dto);
  }

  @Patch(":id/cancel")
  cancel(@CurrentUser("id") userId: string, @Param("id") id: string, @Body() dto: CancelOrderDto) {
    return this.orders.cancel(id, userId, dto.reason);
  }

  @Post(":id/rate")
  rate(@CurrentUser("id") userId: string, @Param("id") id: string, @Body() dto: RateOrderDto) {
    return this.orders.rate(id, userId, dto);
  }
}
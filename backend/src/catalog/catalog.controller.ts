import { Controller, Get } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Controller("services")
export class CatalogController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.serviceType.findMany({ where: { isActive: true }, orderBy: { basePrice: "asc" } });
  }
}
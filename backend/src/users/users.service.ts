import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  UpdateProfileDto,
  UpdateSettingsDto,
  CreateVehicleDto,
  CreateEmergencyContactDto,
  ChangePasswordDto,
  PushTokenDto,
} from "./dto/users.dto";
import bcrypt from "bcryptjs";

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private sanitize(user: any) {
    if (!user) return user;
    const { passwordHash, ...safe } = user;
    return safe;
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        pointsBalance: true,
        preference: true,
        vehicles: { where: { deletedAt: null } },
        emergencyContacts: true,
      },
    });
    if (!user) throw new NotFoundException("User not found");
    return this.sanitize(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({ where: { id: userId }, data: { ...dto } });
    return this.sanitize(user);
  }

  async getSettings(userId: string) {
    let pref = await this.prisma.userPreference.findUnique({ where: { userId } });
    if (!pref) pref = await this.prisma.userPreference.create({ data: { userId } });
    return pref;
  }

  async updateSettings(userId: string, dto: UpdateSettingsDto) {
    return this.prisma.userPreference.upsert({
      where: { userId },
      create: { userId, ...(dto as any) },
      update: { ...(dto as any) },
    });
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.passwordHash) throw new BadRequestException("Password not set for this account");
    const ok = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!ok) throw new BadRequestException("Current password is incorrect");
    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    await this.prisma.session.updateMany({ where: { userId }, data: { isActive: false } });
    return { message: "Password changed. Other sessions were logged out." };
  }

  async listVehicles(userId: string) {
    return this.prisma.vehicle.findMany({ where: { userId, deletedAt: null }, orderBy: { createdAt: "desc" } });
  }

  async addVehicle(userId: string, dto: CreateVehicleDto) {
    if (dto.isPrimary) {
      await this.prisma.vehicle.updateMany({ where: { userId }, data: { isPrimary: false } });
    }
    return this.prisma.vehicle.create({ data: { userId, ...dto } });
  }

  async removeVehicle(userId: string, vehicleId: string) {
    const v = await this.prisma.vehicle.findUnique({ where: { id: vehicleId } });
    if (!v || v.userId !== userId) throw new NotFoundException("Vehicle not found");
    await this.prisma.vehicle.update({ where: { id: vehicleId }, data: { deletedAt: new Date() } });
    return { success: true };
  }

  async listEmergencyContacts(userId: string) {
    return this.prisma.emergencyContact.findMany({ where: { userId } });
  }

  async addEmergencyContact(userId: string, dto: CreateEmergencyContactDto) {
    return this.prisma.emergencyContact.create({ data: { userId, ...dto } });
  }

  async removeEmergencyContact(userId: string, id: string) {
    const c = await this.prisma.emergencyContact.findUnique({ where: { id } });
    if (!c || c.userId !== userId) throw new NotFoundException("Contact not found");
    await this.prisma.emergencyContact.delete({ where: { id } });
    return { success: true };
  }

  async setOnline(userId: string, isOnline: boolean) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException("User not found");
    if (user.role !== "driver" && user.role !== "mechanic") {
      throw new ForbiddenException("Only employees can toggle availability");
    }
    await this.prisma.user.update({ where: { id: userId }, data: { isOnline } });
    return { isOnline };
  }

  async registerPushToken(userId: string, dto: PushTokenDto) {
    await this.prisma.pushToken.upsert({
      where: { token: dto.token },
      create: { userId, token: dto.token, platform: dto.platform },
      update: { userId, platform: dto.platform },
    });
    return { success: true };
  }
}
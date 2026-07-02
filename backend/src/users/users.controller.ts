import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { UsersService } from "./users.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import {
  UpdateProfileDto,
  UpdateSettingsDto,
  CreateVehicleDto,
  CreateEmergencyContactDto,
  ChangePasswordDto,
  OnlineToggleDto,
  PushTokenDto,
} from "./dto/users.dto";

@Controller()
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get("profile")
  getProfile(@CurrentUser("id") userId: string) {
    return this.users.getProfile(userId);
  }

  @Patch("profile")
  updateProfile(@CurrentUser("id") userId: string, @Body() dto: UpdateProfileDto) {
    return this.users.updateProfile(userId, dto);
  }

  @Get("settings")
  getSettings(@CurrentUser("id") userId: string) {
    return this.users.getSettings(userId);
  }

  @Patch("settings")
  updateSettings(@CurrentUser("id") userId: string, @Body() dto: UpdateSettingsDto) {
    return this.users.updateSettings(userId, dto);
  }

  @Patch("me/password")
  changePassword(@CurrentUser("id") userId: string, @Body() dto: ChangePasswordDto) {
    return this.users.changePassword(userId, dto);
  }

  @Patch("me/online")
  setOnline(@CurrentUser("id") userId: string, @Body() dto: OnlineToggleDto) {
    return this.users.setOnline(userId, dto.isOnline);
  }

  @Post("me/push-token")
  pushToken(@CurrentUser("id") userId: string, @Body() dto: PushTokenDto) {
    return this.users.registerPushToken(userId, dto);
  }

  @Get("vehicles")
  vehicles(@CurrentUser("id") userId: string) {
    return this.users.listVehicles(userId);
  }

  @Post("vehicles")
  addVehicle(@CurrentUser("id") userId: string, @Body() dto: CreateVehicleDto) {
    return this.users.addVehicle(userId, dto);
  }

  @Delete("vehicles/:id")
  removeVehicle(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.users.removeVehicle(userId, id);
  }

  @Get("emergency-contacts")
  contacts(@CurrentUser("id") userId: string) {
    return this.users.listEmergencyContacts(userId);
  }

  @Post("emergency-contacts")
  addContact(@CurrentUser("id") userId: string, @Body() dto: CreateEmergencyContactDto) {
    return this.users.addEmergencyContact(userId, dto);
  }

  @Delete("emergency-contacts/:id")
  removeContact(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.users.removeEmergencyContact(userId, id);
  }
}
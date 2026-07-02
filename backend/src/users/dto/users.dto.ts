import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MinLength } from "class-validator";

export class UpdateProfileDto {
  @IsOptional() @IsString() fullName?: string;
  @IsOptional() @IsString() phoneNumber?: string;
  @IsOptional() @IsString() profilePhotoUrl?: string;
}

export class UpdateSettingsDto {
  @IsOptional() @IsIn(["light", "dark", "system"]) theme?: string;
  @IsOptional() @IsIn(["ar", "en"]) language?: string;
  @IsOptional() @IsBoolean() pushEnabled?: boolean;
  @IsOptional() @IsBoolean() emailEnabled?: boolean;
  @IsOptional() @IsBoolean() smsEnabled?: boolean;
  @IsOptional() @IsBoolean() locationSharing?: boolean;
}

export class CreateVehicleDto {
  @IsString() @IsNotEmpty() plateNumber: string;
  @IsOptional() @IsString() make?: string;
  @IsOptional() @IsString() model?: string;
  @IsOptional() @IsInt() year?: number;
  @IsOptional() @IsString() color?: string;
  @IsOptional() @IsString() vin?: string;
  @IsOptional() @IsBoolean() isPrimary?: boolean;
}

export class CreateEmergencyContactDto {
  @IsString() @IsNotEmpty() name: string;
  @IsString() @IsNotEmpty() phoneNumber: string;
  @IsOptional() @IsString() relation?: string;
}

export class ChangePasswordDto {
  @IsString() @IsNotEmpty() currentPassword: string;
  @IsString() @MinLength(8) newPassword: string;
}

export class OnlineToggleDto {
  @IsBoolean() isOnline: boolean;
}

export class PushTokenDto {
  @IsString() @IsNotEmpty() token: string;
  @IsString() @IsNotEmpty() platform: string;
}
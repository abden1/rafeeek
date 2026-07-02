import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, Min, IsNotEmpty } from "class-validator";

export class CreateOrderDto {
  @IsIn(["mechanic", "tow", "tow_fix", "road_help"])
  serviceTypeKey: string;

  @IsNumber() originLatitude: number;
  @IsNumber() originLongitude: number;
  @IsOptional() @IsString() originAddress?: string;

  @IsOptional() @IsNumber() destLatitude?: number;
  @IsOptional() @IsNumber() destLongitude?: number;
  @IsOptional() @IsString() destAddress?: string;

  @IsOptional() @IsString() vehicleId?: string;
  @IsOptional() @IsString() notes?: string;
}

export class UpdateStatusDto {
  @IsIn(["en_route", "arrived", "in_progress", "completed"])
  status: string;
}

export class CancelOrderDto {
  @IsOptional() @IsString() reason?: string;
}

export class RateOrderDto {
  @IsInt() @Min(1) @Max(5) rating: number;
  @IsOptional() @IsString() comment?: string;
}
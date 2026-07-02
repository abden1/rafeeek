import { IsNumber, IsOptional, IsString } from "class-validator";

export class TriggerSosDto {
  @IsNumber() latitude: number;
  @IsNumber() longitude: number;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() notes?: string;
}
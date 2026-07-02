import { IsNumber, IsOptional, IsString } from "class-validator";

export class CreateRoadHelpDto {
  @IsNumber() latitude: number;
  @IsNumber() longitude: number;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() note?: string;
}
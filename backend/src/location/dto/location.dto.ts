import { IsNumber, IsOptional, IsString, IsNotEmpty } from "class-validator";

export class UpdateLocationDto {
  @IsNumber() latitude: number;
  @IsNumber() longitude: number;
  @IsOptional() @IsNumber() heading?: number;
  @IsOptional() @IsNumber() speed?: number;
  @IsOptional() @IsNumber() accuracy?: number;
}

export class SaveLocationDto {
  @IsString() @IsNotEmpty() label: string;
  @IsOptional() @IsString() address?: string;
  @IsNumber() latitude: number;
  @IsNumber() longitude: number;
}
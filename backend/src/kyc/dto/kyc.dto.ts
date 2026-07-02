import { IsIn, IsOptional, IsString } from "class-validator";

export class SubmitKycDto {
  @IsIn(["customer", "employee"])
  userType: "customer" | "employee";

  @IsOptional()
  @IsIn(["driver", "mechanic"])
  employeeType?: "driver" | "mechanic";
}

export class ReviewKycDto {
  @IsIn(["approved", "rejected"])
  decision: "approved" | "rejected";

  @IsOptional()
  @IsString()
  reason?: string;
}
import { Body, Controller, Get, Param, Post, UploadedFiles, UseGuards, UseInterceptors } from "@nestjs/common";
import { AnyFilesInterceptor } from "@nestjs/platform-express";
import { KycService } from "./kyc.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { RolesGuard } from "../common/guards/roles.guard";
import { SubmitKycDto, ReviewKycDto } from "./dto/kyc.dto";

const MAX_FILE_BYTES = 10485760;

@Controller("kyc")
export class KycController {
  constructor(private readonly kyc: KycService) {}

  @Post("submit")
  @UseInterceptors(AnyFilesInterceptor({ limits: { fileSize: MAX_FILE_BYTES, files: 8 } }))
  submit(
    @CurrentUser("id") userId: string,
    @Body() dto: SubmitKycDto,
    @UploadedFiles() files: Array<{ fieldname: string; originalname: string; mimetype: string; buffer: Buffer; size: number }>,
  ) {
    return this.kyc.submit(userId, dto, files);
  }

  @Get("status")
  status(@CurrentUser("id") userId: string) {
    return this.kyc.getStatus(userId);
  }

  @Get("pending")
  @Roles("admin")
  @UseGuards(RolesGuard)
  pending() {
    return this.kyc.listPending();
  }

  @Post("review/:submissionId")
  @Roles("admin")
  @UseGuards(RolesGuard)
  review(@Param("submissionId") submissionId: string, @Body() dto: ReviewKycDto) {
    return this.kyc.review(submissionId, dto);
  }
}
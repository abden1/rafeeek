import { BadRequestException, Controller, Post, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { StorageService } from "../storage/storage.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";

const MAX_FILE_BYTES = 10485760;

@Controller("uploads")
export class UploadsController {
  constructor(private readonly storage: StorageService) {}

  @Post()
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_FILE_BYTES } }))
  async upload(
    @CurrentUser("id") userId: string,
    @UploadedFile() file: { originalname: string; mimetype: string; buffer: Buffer; size: number },
  ) {
    if (!file) throw new BadRequestException("No file uploaded");
    const stored = await this.storage.save(file.buffer, file.originalname, file.mimetype, "uploads/" + userId);
    return { url: stored.url, size: stored.size };
  }
}
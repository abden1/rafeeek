import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { promises as fs } from "fs";
import { join, extname } from "path";
import { randomUUID, createHash } from "crypto";

export interface StoredFile {
  url: string;
  hash: string;
  size: number;
  key: string;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly driver: string;
  private readonly appUrl: string;
  private readonly uploadsRoot = join(process.cwd(), "uploads");

  constructor(private readonly config: ConfigService) {
    this.driver = this.config.get<string>("storage.driver") || "local";
    this.appUrl = this.config.get<string>("appUrl") || "http://localhost:4000";
  }

  async save(buffer: Buffer, originalName: string, mime: string, folder: string): Promise<StoredFile> {
    const hash = createHash("sha256").update(buffer).digest("hex");
    const ext = extname(originalName) || "";
    const key = `${folder}/${randomUUID()}${ext}`;

    if (this.driver === "s3") {
      return this.saveToS3(buffer, key, mime, hash);
    }
    return this.saveLocal(buffer, key, hash);
  }

  private async saveLocal(buffer: Buffer, key: string, hash: string): Promise<StoredFile> {
    const fullPath = join(this.uploadsRoot, key);
    await fs.mkdir(join(fullPath, ".."), { recursive: true });
    await fs.writeFile(fullPath, buffer);
    return { url: `${this.appUrl}/uploads/${key}`, hash, size: buffer.length, key };
  }

  private async saveToS3(buffer: Buffer, key: string, mime: string, hash: string): Promise<StoredFile> {
    const region = this.config.get<string>("storage.s3Region");
    const bucket = this.config.get<string>("storage.s3Bucket");
    const endpoint = this.config.get<string>("storage.s3Endpoint") || undefined;
    const s3mod = await import("@aws-sdk/client-s3");
    const client = new s3mod.S3Client({
      region,
      endpoint,
      credentials: {
        accessKeyId: this.config.get<string>("storage.s3AccessKeyId") as string,
        secretAccessKey: this.config.get<string>("storage.s3SecretAccessKey") as string,
      },
    });
    await client.send(
      new s3mod.PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: mime,
        ServerSideEncryption: "AES256",
      }),
    );
    const base = endpoint ? `${endpoint}/${bucket}` : `https://${bucket}.s3.${region}.amazonaws.com`;
    return { url: `${base}/${key}`, hash, size: buffer.length, key };
  }
}
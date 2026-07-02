import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { StorageService } from "../storage/storage.service";
import { NotificationsService } from "../notifications/notifications.service";
import { SubmitKycDto, ReviewKycDto } from "./dto/kyc.dto";
import { DocumentType, EmployeeType } from "@prisma/client";

const REQUIRED: Record<string, DocumentType[]> = {
  customer: [DocumentType.car_license_front, DocumentType.car_license_back, DocumentType.profile_photo],
  employee: [
    DocumentType.national_id_front,
    DocumentType.national_id_back,
    DocumentType.employee_photo,
    DocumentType.criminal_record,
    DocumentType.driver_license,
    DocumentType.vehicle_registration,
  ],
};

const VALID_TYPES = new Set(Object.values(DocumentType));

@Injectable()
export class KycService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
  ) {}

  async submit(userId: string, dto: SubmitKycDto, files: Array<{ fieldname: string; originalname: string; mimetype: string; buffer: Buffer; size: number }>) {
    if (!files || files.length === 0) throw new BadRequestException("No documents uploaded");

    for (const f of files) {
      if (!VALID_TYPES.has(f.fieldname as DocumentType)) {
        throw new BadRequestException("Unknown document type: " + f.fieldname);
      }
    }

    const provided = new Set(files.map((f) => f.fieldname));
    const required = REQUIRED[dto.userType];
    const missing = required.filter((r) => !provided.has(r));
    if (missing.length > 0) {
      throw new BadRequestException("Missing required documents: " + missing.join(", "));
    }

    const submission = await this.prisma.kycSubmission.create({
      data: {
        userId,
        userType: dto.userType,
        employeeType: dto.userType === "employee" ? ((dto.employeeType as EmployeeType) || EmployeeType.driver) : null,
        status: "pending",
      },
    });

    for (const f of files) {
      const stored = await this.storage.save(f.buffer, f.originalname, f.mimetype, "kyc/" + userId);
      await this.prisma.kycDocument.create({
        data: {
          submissionId: submission.id,
          documentType: f.fieldname as DocumentType,
          fileUrl: stored.url,
          fileHash: stored.hash,
          mimeType: f.mimetype,
          sizeBytes: f.size,
        },
      });
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        kycStatus: "pending",
        employeeType: dto.userType === "employee" ? ((dto.employeeType as EmployeeType) || EmployeeType.driver) : undefined,
      },
    });

    return this.getStatus(userId);
  }

  async getStatus(userId: string) {
    const submission = await this.prisma.kycSubmission.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: { documents: true },
    });
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { kycStatus: true } });
    return { kycStatus: user?.kycStatus || "not_submitted", submission };
  }

  async review(submissionId: string, dto: ReviewKycDto) {
    const submission = await this.prisma.kycSubmission.findUnique({ where: { id: submissionId } });
    if (!submission) throw new NotFoundException("Submission not found");

    await this.prisma.kycSubmission.update({
      where: { id: submissionId },
      data: { status: dto.decision, rejectionReason: dto.reason || null, reviewedAt: new Date() },
    });

    await this.prisma.user.update({
      where: { id: submission.userId },
      data: {
        kycStatus: dto.decision,
        accountStatus: dto.decision === "approved" ? "active" : undefined,
      },
    });

    await this.notifications.create(submission.userId, {
      type: "kyc",
      title: dto.decision === "approved" ? "KYC approved" : "KYC needs attention",
      body:
        dto.decision === "approved"
          ? "Your identity verification was approved. You now have full access."
          : "Your KYC was rejected: " + (dto.reason || "Please resubmit your documents."),
    });

    return { success: true };
  }

  async listPending() {
    return this.prisma.kycSubmission.findMany({
      where: { status: "pending" },
      orderBy: { createdAt: "asc" },
      include: { documents: true, user: { select: { id: true, fullName: true, email: true, role: true } } },
    });
  }
}
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import nodemailer, { Transporter } from "nodemailer";

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>("mail.host");
    this.from = this.config.get<string>("mail.from") || "Rafeek <no-reply@rafeek.app>";
    if (host) {
      this.transporter = nodemailer.createTransport({
        host,
        port: this.config.get<number>("mail.port"),
        secure: this.config.get<boolean>("mail.secure"),
        auth: {
          user: this.config.get<string>("mail.user"),
          pass: this.config.get<string>("mail.pass"),
        },
      });
      this.logger.log("SMTP transport configured");
    } else {
      this.logger.warn("SMTP not configured. Emails (including OTP codes) will be logged to the console.");
    }
  }

  async sendMail(to: string, subject: string, html: string, text?: string): Promise<void> {
    if (!this.transporter) {
      this.logger.log(`[DEV EMAIL] To: ${to} | Subject: ${subject}\n${text || html}`);
      return;
    }
    try {
      await this.transporter.sendMail({ from: this.from, to, subject, html, text });
      this.logger.log(`Email sent to ${to}: ${subject}`);
    } catch (err) {
      this.logger.error(`Failed to send email to ${to}`, err as Error);
      this.logger.log(`[FALLBACK EMAIL LOG] To: ${to} | Subject: ${subject}\n${text || html}`);
    }
  }

  async sendOtp(to: string, code: string, purpose: string): Promise<void> {
    const subject = "Your Rafeek verification code";
    const html =
      "<div style=\"font-family:sans-serif;max-width:480px;margin:auto\">" +
      "<h2 style=\"color:#41B06E\">Rafeek</h2>" +
      "<p>Your verification code for <b>" + purpose + "</b> is:</p>" +
      "<p style=\"font-size:32px;letter-spacing:8px;font-weight:bold;color:#141E46\">" + code + "</p>" +
      "<p>This code expires in 10 minutes. If you did not request it, ignore this email.</p>" +
      "</div>";
    const text = `Your Rafeek code for ${purpose} is ${code} (expires in 10 minutes).`;
    this.logger.log(`[OTP] ${to} -> ${code} (${purpose})`);
    await this.sendMail(to, subject, html, text);
  }
}
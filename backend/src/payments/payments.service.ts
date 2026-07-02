import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import Stripe from "stripe";

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private stripe: Stripe | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
  ) {
    const key = this.config.get<string>("stripe.secretKey");
    if (key) {
      this.stripe = new Stripe(key);
      this.logger.log("Stripe configured");
    } else {
      this.logger.warn("STRIPE_SECRET_KEY not set. Use the dev grant-pro endpoint to test the Pro plan.");
    }
  }

  async createCheckout(userId: string) {
    if (!this.stripe) throw new HttpException("Payments not configured on the server", HttpStatus.SERVICE_UNAVAILABLE);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException("User not found");

    let customerId = user.stripeCustomerId;
    if (!customerId) {
      const customer = await this.stripe.customers.create({ email: user.email, name: user.fullName, metadata: { userId } });
      customerId = customer.id;
      await this.prisma.user.update({ where: { id: userId }, data: { stripeCustomerId: customerId } });
    }

    const priceId = this.config.get<string>("stripe.proPriceId");
    if (!priceId) throw new HttpException("STRIPE_PRO_PRICE_ID not set", HttpStatus.SERVICE_UNAVAILABLE);

    const session = await this.stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: this.config.get<string>("stripe.successUrl") as string,
      cancel_url: this.config.get<string>("stripe.cancelUrl") as string,
      metadata: { userId },
    });
    return { url: session.url };
  }

  private async userIdFromCustomer(customerId: string): Promise<string | null> {
    const u = await this.prisma.user.findFirst({ where: { stripeCustomerId: customerId } });
    return u ? u.id : null;
  }

  private async grantPro(userId: string, source: string) {
    const until = new Date();
    until.setMonth(until.getMonth() + 1);
    await this.prisma.user.update({ where: { id: userId }, data: { plan: "pro", proUntil: until } });
    await this.prisma.paymentTransaction.create({
      data: { userId, amount: 10, currency: "usd", status: "succeeded", gateway: source, description: "Rafeek Pro subscription" },
    });
    await this.notifications.create(userId, {
      type: "payment",
      title: "Welcome to Rafeek Pro",
      body: "Your Pro plan is active. The AI mechanic assistant is now unlocked.",
    });
    this.logger.log("Granted Pro to " + userId + " via " + source);
  }

  async handleWebhook(rawBody: Buffer, signature: string) {
    if (!this.stripe) throw new HttpException("Payments not configured", HttpStatus.SERVICE_UNAVAILABLE);
    const webhookSecret = this.config.get<string>("stripe.webhookSecret");
    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, signature, webhookSecret as string);
    } catch (e) {
      throw new BadRequestException("Invalid Stripe signature");
    }

    if (event.type === "checkout.session.completed" || event.type === "invoice.paid") {
      const obj: any = event.data.object;
      const userId = (obj.metadata && obj.metadata.userId) || (obj.customer ? await this.userIdFromCustomer(obj.customer) : null);
      if (userId) await this.grantPro(userId, "stripe");
    } else if (event.type === "customer.subscription.deleted") {
      const obj: any = event.data.object;
      const userId = obj.customer ? await this.userIdFromCustomer(obj.customer) : null;
      if (userId) await this.prisma.user.update({ where: { id: userId }, data: { plan: "free" } });
    }
    return { received: true };
  }

  async devGrantPro(userId: string) {
    if (this.config.get<string>("env") === "production") {
      throw new ForbiddenException("Not available in production");
    }
    await this.grantPro(userId, "dev");
    return { success: true, message: "Pro granted for 30 days (dev only)" };
  }

  async getPlan(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { plan: true, proUntil: true } });
    const isPro = user?.plan === "pro" && user.proUntil && new Date(user.proUntil) > new Date();
    return { plan: user?.plan || "free", proUntil: user?.proUntil || null, isPro: !!isPro };
  }

  async listTransactions(userId: string) {
    return this.prisma.paymentTransaction.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50 });
  }
}
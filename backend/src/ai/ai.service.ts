import { ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { RAFEEK_SYSTEM_PROMPT, localMechanicReply } from "./ai.prompts";
import { SendMessageDto, CreateConversationDto } from "./dto/ai.dto";

interface ChatMessage {
  role: string;
  content: any;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private startOfMonth() {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }
  private startOfDay() {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  private estimate(text: string) {
    return Math.ceil((text || "").length/4);
  }

  private async requirePro(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException("User not found");
    if (user.accountStatus === "suspended") throw new ForbiddenException("Account suspended");
    const isPro = user.plan === "pro" && user.proUntil && new Date(user.proUntil) > new Date();
    if (!isPro) {
      throw new HttpException(
        { message: "The AI assistant is a Pro feature (10 USD per month). Upgrade to continue.", upgradeRequired: true },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
    return user;
  }

  private async assertBudget(userId: string) {
    const monthlyLimit = this.config.get<number>("ai.monthlyTokenLimit") || 1500000;
    const agg = await this.prisma.aiMessage.aggregate({
      _sum: { tokensUsed: true },
      where: { conversation: { userId }, createdAt: { gte: this.startOfMonth() } },
    });
    if ((agg._sum.tokensUsed || 0) >= monthlyLimit) {
      throw new HttpException("Monthly AI usage limit reached.", HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  private async assertDailySessions(userId: string) {
    const dailyLimit = this.config.get<number>("ai.dailySessionLimit") || 5;
    const count = await this.prisma.aiConversation.count({ where: { userId, createdAt: { gte: this.startOfDay() } } });
    if (count >= dailyLimit) {
      throw new HttpException("Daily session limit reached (" + dailyLimit + "). Try again tomorrow.", HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  async listConversations(userId: string) {
    return this.prisma.aiConversation.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: 50,
      include: { _count: { select: { messages: true } } },
    });
  }

  async getConversation(userId: string, id: string) {
    const c = await this.prisma.aiConversation.findUnique({ where: { id }, include: { messages: { orderBy: { createdAt: "asc" } } } });
    if (!c || c.userId !== userId) throw new NotFoundException("Conversation not found");
    return c;
  }

  async createConversation(userId: string, dto: CreateConversationDto) {
    await this.requirePro(userId);
    await this.assertDailySessions(userId);
    return this.prisma.aiConversation.create({
      data: { userId, contextType: (dto.contextType as any) || "general", orderId: dto.orderId || null },
    });
  }

  async deleteConversation(userId: string, id: string) {
    const c = await this.prisma.aiConversation.findUnique({ where: { id } });
    if (!c || c.userId !== userId) throw new NotFoundException("Conversation not found");
    await this.prisma.aiConversation.delete({ where: { id } });
    return { success: true };
  }

  async sendMessage(userId: string, dto: SendMessageDto) {
    await this.requirePro(userId);
    await this.assertBudget(userId);

    let conversation = dto.conversationId
      ? await this.prisma.aiConversation.findUnique({ where: { id: dto.conversationId } })
      : null;

    if (dto.conversationId) {
      if (!conversation || conversation.userId !== userId) throw new NotFoundException("Conversation not found");
    } else {
      await this.assertDailySessions(userId);
      conversation = await this.prisma.aiConversation.create({
        data: { userId, title: dto.content.slice(0, 40), contextType: (dto.contextType as any) || "general", orderId: dto.orderId || null },
      });
    }

    await this.prisma.aiMessage.create({
      data: { conversationId: conversation.id, role: "user", content: dto.content, attachmentUrl: dto.attachmentUrl || null, tokensUsed: this.estimate(dto.content) },
    });

    const history = await this.prisma.aiMessage.findMany({ where: { conversationId: conversation.id }, orderBy: { createdAt: "asc" }, take: 20 });
    const messages: ChatMessage[] = [
      { role: "system", content: RAFEEK_SYSTEM_PROMPT },
      ...history.map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content })),
    ];

    const { content: replyText, tokens } = await this.callModel(messages, dto.attachmentUrl);

    const assistantMsg = await this.prisma.aiMessage.create({
      data: { conversationId: conversation.id, role: "assistant", content: replyText, tokensUsed: tokens },
    });

    await this.prisma.aiConversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date(), ...(conversation.title === "New conversation" ? { title: dto.content.slice(0, 40) } : {}) },
    });

    return { conversationId: conversation.id, message: assistantMsg };
  }

  private lastUserText(messages: ChatMessage[]): string {
    const m = [...messages].reverse().find((x) => x.role === "user");
    if (!m) return "";
    return typeof m.content === "string" ? m.content : "";
  }

  private async tryProvider(model: string, baseUrl: string, apiKey: string, payloadMessages: any[]) {
    const isOpenRouter = (baseUrl || "").includes("openrouter");
    const headers: Record<string, string> = { "Content-Type": "application/json", "Authorization": "Bearer " + apiKey };
    if (isOpenRouter) {
      headers["HTTP-Referer"] = this.config.get<string>("appUrl") || "http://localhost:4000";
      headers["X-Title"] = "Rafeek";
    }
    const payload: any = { model, messages: payloadMessages, temperature: 0.4, max_tokens: 1000 };
    if (isOpenRouter) payload.reasoning = { max_tokens: 256 };

    const res = await fetch(baseUrl + "/chat/completions", { method: "POST", headers, body: JSON.stringify(payload) });
    if (!res.ok) throw new Error("status " + res.status);
    const data: any = await res.json();
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!content) throw new Error("empty content");
    const tokens = (data.usage && data.usage.total_tokens) || this.estimate(content);
    return { content, tokens };
  }

  private async callModel(messages: ChatMessage[], attachmentUrl?: string) {
    const apiKey = this.config.get<string>("ai.apiKey");
    const baseUrl = this.config.get<string>("ai.baseUrl") || "";
    const mediaModel = this.config.get<string>("ai.mediaModel");
    const mainModel = this.config.get<string>("ai.model");
    const fallbackModel = this.config.get<string>("ai.fallbackModel");
    const lastUserText = this.lastUserText(messages);

    if (!apiKey) {
      const base = localMechanicReply(lastUserText);
      return { content: base, tokens: this.estimate(base) };
    }

    const visionMessages = (): any[] =>
      messages.map((m, i) =>
        i === messages.length - 1 && m.role === "user"
          ? { role: "user", content: [{ type: "text", text: lastUserText }, { type: "image_url", image_url: { url: attachmentUrl } }] }
          : m,
      );

    const candidates: string[] = [];
    if (attachmentUrl && mediaModel) candidates.push(mediaModel);
    if (mainModel) candidates.push(mainModel);
    if (fallbackModel) candidates.push(fallbackModel);

    const tried = new Set<string>();
    for (const model of candidates) {
      if (!model || tried.has(model)) continue;
      tried.add(model);
      const useVision = !!(attachmentUrl && model === mediaModel);
      try {
        return await this.tryProvider(model, baseUrl, apiKey, useVision ? visionMessages() : messages);
      } catch (e) {
        this.logger.warn("AI model " + model + " unavailable: " + (e as Error).message);
      }
    }

    return { content: localMechanicReply(lastUserText), tokens: 0 };
  }

  async feedback(messageId: string, value: number) {
    await this.prisma.aiMessage.update({ where: { id: messageId }, data: { feedback: value } });
    return { success: true };
  }

  async usage(userId: string) {
    const monthlyLimit = this.config.get<number>("ai.monthlyTokenLimit") || 1500000;
    const dailyLimit = this.config.get<number>("ai.dailySessionLimit") || 5;
    const agg = await this.prisma.aiMessage.aggregate({ _sum: { tokensUsed: true }, where: { conversation: { userId }, createdAt: { gte: this.startOfMonth() } } });
    const sessionsToday = await this.prisma.aiConversation.count({ where: { userId, createdAt: { gte: this.startOfDay() } } });
    return { tokensUsed: agg._sum.tokensUsed || 0, monthlyLimit, sessionsToday, dailySessionLimit: dailyLimit };
  }
}
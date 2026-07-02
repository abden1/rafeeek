import { Body, Controller, Delete, Get, Param, Post } from "@nestjs/common";
import { AiService } from "./ai.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { SendMessageDto, CreateConversationDto, FeedbackDto } from "./dto/ai.dto";

@Controller("ai")
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Get("conversations")
  conversations(@CurrentUser("id") userId: string) {
    return this.ai.listConversations(userId);
  }

  @Post("conversations")
  createConversation(@CurrentUser("id") userId: string, @Body() dto: CreateConversationDto) {
    return this.ai.createConversation(userId, dto);
  }

  @Get("conversations/:id")
  conversation(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.ai.getConversation(userId, id);
  }

  @Delete("conversations/:id")
  remove(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.ai.deleteConversation(userId, id);
  }

  @Post("messages")
  send(@CurrentUser("id") userId: string, @Body() dto: SendMessageDto) {
    return this.ai.sendMessage(userId, dto);
  }

  @Post("messages/:id/feedback")
  feedback(@Param("id") id: string, @Body() dto: FeedbackDto) {
    return this.ai.feedback(id, dto.value);
  }

  @Get("usage")
  usage(@CurrentUser("id") userId: string) {
    return this.ai.usage(userId);
  }
}
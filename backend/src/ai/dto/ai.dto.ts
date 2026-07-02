import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";

export class SendMessageDto {
  @IsString() @IsNotEmpty() content: string;
  @IsOptional() @IsString() conversationId?: string;
  @IsOptional() @IsString() attachmentUrl?: string;
  @IsOptional() @IsIn(["general", "order_support", "sos_guidance", "mechanic_advice"]) contextType?: string;
  @IsOptional() @IsString() orderId?: string;
}

export class CreateConversationDto {
  @IsOptional() @IsIn(["general", "order_support", "sos_guidance", "mechanic_advice"]) contextType?: string;
  @IsOptional() @IsString() orderId?: string;
}

export class FeedbackDto {
  @IsIn([1, -1] as any) value: number;
}
import { Body, Controller, Get, Post, Req, HttpCode } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { Request } from "express";
import { AuthService } from "./auth.service";
import { OauthService } from "./oauth.service";
import { Public } from "../common/decorators/public.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import {
  SignupDto,
  LoginDto,
  ForgotPasswordDto,
  VerifyOtpDto,
  ResetPasswordDto,
  VerifyEmailDto,
  RefreshDto,
  GoogleOauthDto,
  AppleOauthDto,
} from "./dto/auth.dto";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly oauth: OauthService,
  ) {}

  private device(req: Request) {
    return { deviceInfo: (req.headers["user-agent"] as string) || "unknown", ip: req.ip || "" };
  }

  @Public()
  @Post("signup")
  signup(@Body() dto: SignupDto, @Req() req: Request) {
    const { deviceInfo, ip } = this.device(req);
    return this.auth.signup(dto, deviceInfo, ip);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("login")
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Req() req: Request) {
    const { deviceInfo, ip } = this.device(req);
    return this.auth.login(dto, deviceInfo, ip);
  }

  @Public()
  @Post("oauth/google")
  @HttpCode(200)
  google(@Body() dto: GoogleOauthDto, @Req() req: Request) {
    const { deviceInfo, ip } = this.device(req);
    return this.oauth.googleLogin(dto.idToken, deviceInfo, ip);
  }

  @Public()
  @Post("oauth/apple")
  @HttpCode(200)
  apple(@Body() dto: AppleOauthDto, @Req() req: Request) {
    const { deviceInfo, ip } = this.device(req);
    return this.oauth.appleLogin(dto.identityToken, dto.fullName, deviceInfo, ip);
  }

  @Public()
  @Post("refresh")
  @HttpCode(200)
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Post("logout")
  @HttpCode(200)
  logout(@Body() dto: RefreshDto) {
    return this.auth.logout(dto.refreshToken);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 3600000 } })
  @Post("forgot-password")
  @HttpCode(200)
  forgot(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto);
  }

  @Public()
  @Post("verify-otp")
  @HttpCode(200)
  verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.auth.verifyResetOtp(dto);
  }

  @Public()
  @Post("reset-password")
  @HttpCode(200)
  reset(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @Public()
  @Post("verify-email")
  @HttpCode(200)
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.auth.verifyEmail(dto);
  }

  @Public()
  @Post("resend-verification")
  @HttpCode(200)
  resend(@Body() body: { email: string }) {
    return this.auth.resendVerification(body.email);
  }

  @Get("me")
  me(@CurrentUser() user: any) {
    return user;
  }
}
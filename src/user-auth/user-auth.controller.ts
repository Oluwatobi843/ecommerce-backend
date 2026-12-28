
import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';

import { UserAuthService } from './user-auth.service';

import { RequestPasswordResetDto } from './dto/request-password-reset.dto';
import { VerifyPasswordResetOtpDto } from './dto/verify-password-reset-otp.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

import { RegisterDto } from './dto/register.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResendOtpDto } from './dto/resend-otp.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';

import { ChangeEmailDto } from './dto/change-email.dto';
import { VerifyChangeEmailDto } from './dto/verify-change-email.dto';

import { Auth } from './decorators/auth.decorator';
import { CurrentUser } from './decorators/current-user.decorator';
import type { AuthenticatedUser } from './decorators/current-user.decorator';

@Controller('user-auth')
export class UserAuthController {
  constructor(
    private readonly userAuthService: UserAuthService,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() registerDto: RegisterDto) {
    return this.userAuthService.register(registerDto);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(@Body() verifyOtpDto: VerifyOtpDto) {
    return this.userAuthService.verifyEmail(verifyOtpDto);
  }

  @Post('resend-verification-otp')
  @HttpCode(HttpStatus.OK)
  async resendVerificationOtp(@Body() resendOtpDto: ResendOtpDto) {
    return this.userAuthService.resendVerificationOtp(resendOtpDto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() loginDto: LoginDto) {
    return this.userAuthService.login(loginDto);
  }

  @Post('refresh-token')
  @HttpCode(HttpStatus.OK)
  async refreshToken(@Body() refreshTokenDto: RefreshTokenDto) {
    return this.userAuthService.refreshToken(refreshTokenDto);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Body() refreshTokenDto: RefreshTokenDto) {
    return this.userAuthService.logout(refreshTokenDto);
  }

  @Post('request-password-reset')
  @HttpCode(HttpStatus.OK)
  async requestPasswordReset(
    @Body() requestPasswordResetDto: RequestPasswordResetDto,
  ) {
    return this.userAuthService.requestPasswordReset(
      requestPasswordResetDto,
    );
  }

  @Post('verify-password-reset-otp')
  @HttpCode(HttpStatus.OK)
  async verifyPasswordResetOtp(
    @Body() verifyPasswordResetOtpDto: VerifyPasswordResetOtpDto,
  ) {
    return this.userAuthService.verifyPasswordResetOtp(
      verifyPasswordResetOtpDto,
    );
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
    return this.userAuthService.resetPassword(resetPasswordDto);
  }

  @Auth()
  @Post('change-email')
  @HttpCode(HttpStatus.OK)
  async changeEmail(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() changeEmailDto: ChangeEmailDto,
  ) {
    return this.userAuthService.changeEmail(
      currentUser.id,
      changeEmailDto,
    );
  }

  @Auth()
  @Post('verify-change-email')
  @HttpCode(HttpStatus.OK)
  async verifyChangeEmail(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() verifyChangeEmailDto: VerifyChangeEmailDto,
  ) {
    return this.userAuthService.verifyChangeEmail(
      currentUser.id,
      verifyChangeEmailDto,
    );
  }
}


import {
  Controller,
  Get,
  Post,
  Body,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';

import { TwoFactorAuthService } from './two-factor-auth.service';

import { SecurityProofDto } from './dto/security-proof.dto';

import { EnableTwoFactorDto } from './dto/enable-two-factor.dto';
import { VerifyTwoFactorLoginDto } from './dto/verify-two-factor-login.dto';

import { Auth } from '../user-auth/decorators/auth.decorator';
import { CurrentUser } from '../user-auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../user-auth/decorators/current-user.decorator';

@Controller('two-factor-auth')
export class TwoFactorAuthController {
  constructor(
    private readonly twoFactorAuthService: TwoFactorAuthService,
  ) {}

  @Auth()
  @Get('status')
  @HttpCode(HttpStatus.OK)
  async retrieveStatus(
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.twoFactorAuthService.retrieveStatus(currentUser.id);
  }

    @Auth()
  @Post('setup')
  @HttpCode(HttpStatus.OK)
  async startTwoFactorSetup(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() securityProofDto: SecurityProofDto,
  ) {
    return this.twoFactorAuthService.startTwoFactorSetup(
      currentUser.id,
      securityProofDto,
    );
  }

    @Auth()
  @Post('enable')
  @HttpCode(HttpStatus.OK)
  async enableTwoFactor(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() enableTwoFactorDto: EnableTwoFactorDto,
  ) {
    return this.twoFactorAuthService.enableTwoFactor(
      currentUser.id,
      enableTwoFactorDto,
    );
  }

    @Auth()
  @Post('disable')
  @HttpCode(HttpStatus.OK)
  async disableTwoFactor(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() securityProofDto: SecurityProofDto,
  ) {
    return this.twoFactorAuthService.disableTwoFactor(
      currentUser.id,
      securityProofDto,
    );
  }

    @Post('verify-login')
  @HttpCode(HttpStatus.OK)
  async verifyTwoFactorLogin(
    @Body() verifyTwoFactorLoginDto: VerifyTwoFactorLoginDto,
  ) {
    return this.twoFactorAuthService.verifyTwoFactorLogin(
      verifyTwoFactorLoginDto,
    );
  }
}
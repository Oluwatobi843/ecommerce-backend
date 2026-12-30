
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';

import { User } from './entities/user.entity';
import { UserAuthController } from './user-auth.controller';
import { UserAuthService } from './user-auth.service';

import { UserHelper } from './helper/user-function';
import { JwtHelper } from './helper/jwt-helper';
import { UserOnboardingHelper } from './helper/user-onboarding.helper';
import { ManagerAccessHelper } from './helper/manager-access.helper';
import { EmailVerification } from './entities/email-verification.entity';
import { OtpHelper } from './helper/otp.helper';

import { MailModule } from '../mail/mail.module';
import { TwoFactorAuthModule } from '../two-factor-auth/two-factor-auth.module';

import { JwtStrategy } from './strategies/jwt.strategy';
import { RolesGuard } from './guards/roles.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, EmailVerification]),
    JwtModule.register({}),
    MailModule,
    TwoFactorAuthModule,
  ],
  controllers: [UserAuthController],
  providers: [
    UserAuthService,
    UserHelper,
    JwtHelper,
    OtpHelper,
    UserOnboardingHelper,
    ManagerAccessHelper,
    JwtStrategy,
    RolesGuard,
  ],
  exports: [UserAuthService],
})
export class UserAuthModule {}

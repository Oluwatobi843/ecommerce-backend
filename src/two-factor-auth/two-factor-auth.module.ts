import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';

import { User } from '../user-auth/entities/user.entity';
import { UserSecurity } from './entities/user-security.entity';

import { UserHelper } from '../user-auth/helper/user-function';
import { JwtHelper } from '../user-auth/helper/jwt-helper';
import { ManagerAccessHelper } from '../user-auth/helper/manager-access.helper';

import { TwoFactorAuthController } from './two-factor-auth.controller';
import { TwoFactorAuthService } from './two-factor-auth.service';
import { TwoFactorAuthHelper } from './helper/two-factor-auth.helper';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, UserSecurity]),
    JwtModule.register({}),
  ],
  controllers: [TwoFactorAuthController],
  providers: [
    TwoFactorAuthService,
    TwoFactorAuthHelper,
    UserHelper,
    JwtHelper,
    ManagerAccessHelper,
  ],
  exports: [TwoFactorAuthService],
})
export class TwoFactorAuthModule {}
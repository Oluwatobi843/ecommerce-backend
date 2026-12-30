import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
} from '@nestjs/common';

import { DataSource, EntityManager } from 'typeorm';
import * as bcrypt from 'bcrypt';

import { User } from '../user-auth/entities/user.entity';
import { UserSecurity } from './entities/user-security.entity';

import { UserHelper } from '../user-auth/helper/user-function';
import { JwtHelper } from '../user-auth/helper/jwt-helper';
import { ManagerAccessHelper } from '../user-auth/helper/manager-access.helper';

import { TwoFactorAuthHelper } from './helper/two-factor-auth.helper';

import { USER_MESSAGES } from '../user-auth/helper/user-message';

import { SecurityProofDto } from './dto/security-proof.dto';
import { EnableTwoFactorDto } from './dto/enable-two-factor.dto';
import { VerifyTwoFactorLoginDto } from './dto/verify-two-factor-login.dto';

import {
  TwoFactorStatusResponse,
  TwoFactorSetupResponse,
  TwoFactorEnabledResponse,
  TwoFactorDisabledResponse,
  TwoFactorLoginChallenge,
} from './interface/two-factor-auth-response.interface';

import { TWO_FACTOR_MESSAGES } from './helper/two-factor-auth.messages';

@Injectable()
export class TwoFactorAuthService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly userHelper: UserHelper,
    private readonly managerAccessHelper: ManagerAccessHelper,
    private readonly twoFactorAuthHelper: TwoFactorAuthHelper,
    private readonly jwtHelper: JwtHelper,
  ) {}

async retrieveStatus(userId: string): Promise<TwoFactorStatusResponse> {
  const userRepository = this.dataSource.getRepository(User);
  const securityRepository = this.dataSource.getRepository(UserSecurity);

  const user = await userRepository.findOne({
    where: { id: userId },
  });

  if (!user) {
    throw new NotFoundException(USER_MESSAGES.USER_NOT_FOUND);
  }

  const security = await securityRepository
    .createQueryBuilder('security')
    .addSelect('security.pendingTwoFactorSecret')
    .where('security.userId = :userId', { userId })
    .getOne();

  return {
    enabled: security?.twoFactorEnabled ?? false,
    setupPending: Boolean(
      security?.pendingTwoFactorSecret &&
      security.setupExpiresAt &&
      security.setupExpiresAt.getTime() > Date.now(),
    ),
  };
}

async createLoginChallengeIfRequired(
  user: User,
  manager: EntityManager,
): Promise<TwoFactorLoginChallenge | null> {
  const securityRepository = manager.getRepository(UserSecurity);

  const security = await securityRepository.findOne({
    where: {
      userId: user.id,
      twoFactorEnabled: true,
    },
  });

  if (!security) {
    return null;
  }

  const loginChallenge =
    this.twoFactorAuthHelper.generateLoginChallenge();

  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  security.loginChallengeHash =
    this.twoFactorAuthHelper.hashLoginChallenge(loginChallenge);

  security.loginChallengeExpiresAt = expiresAt;
  security.loginChallengeAttempts = 0;
  security.loginChallengeAuthVersion = user.authVersion;

  await securityRepository.save(security);

  return {
    requiresTwoFactor: true,
    loginChallenge,
    expiresAt,
  };
}

async startTwoFactorSetup(
  userId: string,
  dto: SecurityProofDto,
): Promise<TwoFactorSetupResponse> {
  const result = await this.dataSource.transaction(async (manager) => {
    const userRepository = manager.getRepository(User);
    const securityRepository = manager.getRepository(UserSecurity);

    const user = await userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.id = :userId', { userId })
      .setLock('pessimistic_write')
      .getOne();

    if (!user) {
      throw new NotFoundException(USER_MESSAGES.USER_NOT_FOUND);
    }

    if (!user.isActive) {
      throw new ForbiddenException(USER_MESSAGES.ACCOUNT_DISABLED);
    }

    if (!user.isVerified) {
      throw new ForbiddenException(USER_MESSAGES.EMAIL_NOT_VERIFIED);
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.password,
    );

    if (!passwordMatches) {
      throw new UnauthorizedException(
        TWO_FACTOR_MESSAGES.INVALID_CREDENTIALS,
      );
    }

    let security = await securityRepository.findOne({
      where: { userId },
      lock: { mode: 'pessimistic_write' },
    });

    if (security?.twoFactorEnabled) {
      throw new ConflictException(
        TWO_FACTOR_MESSAGES.ALREADY_ENABLED,
      );
    }

    if (!security) {
      security = securityRepository.create({ userId });
    }

    const secret = this.twoFactorAuthHelper.generateTotpSecret();

    const otpauthUrl = this.twoFactorAuthHelper.generateOtpAuthUrl(
      user.email,
      secret,
    );

    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    security.pendingTwoFactorSecret =
      this.twoFactorAuthHelper.encryptSecret(secret);

    security.setupExpiresAt = expiresAt;
    security.setupAuthVersion = user.authVersion;

    await securityRepository.save(security);

    const qrCode =
      await this.twoFactorAuthHelper.generateQrCode(otpauthUrl);

    return {
      secret,
      otpauthUrl,
      qrCode,
      expiresAt,
    };
  });

  return result;
}


async enableTwoFactor(
  userId: string,
  dto: EnableTwoFactorDto,
): Promise<TwoFactorEnabledResponse> {
  const result = await this.dataSource.transaction(async (manager) => {
    const userRepository = manager.getRepository(User);
    const securityRepository = manager.getRepository(UserSecurity);

    const user = await userRepository
      .createQueryBuilder('user')
      .addSelect('user.refreshTokenHash')
      .where('user.id = :userId', { userId })
      .setLock('pessimistic_write')
      .getOne();

    if (!user) {
      throw new NotFoundException(USER_MESSAGES.USER_NOT_FOUND);
    }

    const security = await securityRepository
      .createQueryBuilder('security')
      .addSelect('security.pendingTwoFactorSecret')
      .where('security.userId = :userId', { userId })
      .setLock('pessimistic_write')
      .getOne();

    if (!security || !security.pendingTwoFactorSecret) {
      return { status: 'SETUP_INVALID' as const };
    }

    if (security.twoFactorEnabled) {
      return { status: 'ALREADY_ENABLED' as const };
    }

    if (
      security.blockedUntil &&
      security.blockedUntil.getTime() > Date.now()
    ) {
      return { status: 'BLOCKED' as const };
    }

    if (
      !security.setupExpiresAt ||
      security.setupExpiresAt.getTime() <= Date.now()
    ) {
      security.pendingTwoFactorSecret = null;
      security.setupExpiresAt = null;
      await securityRepository.save(security);

      return { status: 'SETUP_EXPIRED' as const };
    }

    if (security.setupAuthVersion !== user.authVersion) {
      security.pendingTwoFactorSecret = null;
      security.setupExpiresAt = null;
      await securityRepository.save(security);

      return { status: 'SETUP_INVALID' as const };
    }

    if (security.failedAttempts >= 5) {
      security.blockedUntil = new Date(Date.now() + 15 * 60 * 1000);
      await securityRepository.save(security);

      return { status: 'BLOCKED' as const };
    }

    const secret = this.twoFactorAuthHelper.decryptSecret(
      security.pendingTwoFactorSecret,
    );

    const delta = this.twoFactorAuthHelper.verifyTotp(
      dto.code,
      secret,
    );

    if (delta === null) {
      security.failedAttempts += 1;

      if (security.failedAttempts >= 5) {
        security.blockedUntil = new Date(
          Date.now() + 15 * 60 * 1000,
        );
      }

      await securityRepository.save(security);

      return {
        status:
          security.failedAttempts >= 5
            ? 'BLOCKED' as const
            : 'INVALID_CODE' as const,
      };
    }

    const currentTotpStep = Math.floor(Date.now() / 30000);
    const usedTotpStep = currentTotpStep + delta;

    security.twoFactorSecret = security.pendingTwoFactorSecret;
    security.pendingTwoFactorSecret = null;
    security.twoFactorEnabled = true;

    security.setupExpiresAt = null;
    security.setupAuthVersion = 0;

    security.failedAttempts = 0;
    security.blockedUntil = null;

    security.lastUsedTotpStep = String(usedTotpStep);
    security.lastUsedAt = new Date();

    const recoveryCodes =
      this.twoFactorAuthHelper.generateRecoveryCodes(10);

    security.recoveryCodes = await Promise.all(
      recoveryCodes.map((code) =>
        this.twoFactorAuthHelper.hashRecoveryCode(code),
      ),
    );

    // Invalidate existing sessions.
    user.authVersion += 1;
    user.refreshTokenHash = null;

    await userRepository.save(user);
    await securityRepository.save(security);

    return {
      status: 'SUCCESS' as const,
      recoveryCodes,
    };
  });

  if (result.status === 'SETUP_INVALID') {
    throw new BadRequestException(TWO_FACTOR_MESSAGES.SETUP_INVALID);
  }

  if (result.status === 'SETUP_EXPIRED') {
    throw new BadRequestException(TWO_FACTOR_MESSAGES.SETUP_EXPIRED);
  }

  if (result.status === 'ALREADY_ENABLED') {
    throw new ConflictException(TWO_FACTOR_MESSAGES.ALREADY_ENABLED);
  }

  if (result.status === 'INVALID_CODE') {
    throw new UnauthorizedException(TWO_FACTOR_MESSAGES.INVALID_CODE);
  }

  if (result.status === 'BLOCKED') {
    throw new HttpException(
      TWO_FACTOR_MESSAGES.TOO_MANY_ATTEMPTS,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  if (!result.recoveryCodes) {
    throw new InternalServerErrorException(
      TWO_FACTOR_MESSAGES.ENCRYPTION_FAILED,
    );
  }

  return {
    enabled: true,
    recoveryCodes: result.recoveryCodes,
  };
}


async disableTwoFactor(
  userId: string,
  dto: SecurityProofDto,
): Promise<TwoFactorDisabledResponse> {
  await this.dataSource.transaction(async (manager) => {
    const userRepository = manager.getRepository(User);
    const securityRepository = manager.getRepository(UserSecurity);

    const user = await userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .addSelect('user.refreshTokenHash')
      .where('user.id = :userId', { userId })
      .setLock('pessimistic_write')
      .getOne();

    if (!user) {
      throw new NotFoundException(USER_MESSAGES.USER_NOT_FOUND);
    }

    this.managerAccessHelper.ensureAccountIsActive(user);

    if (!user.isVerified) {
      throw new ForbiddenException(USER_MESSAGES.EMAIL_NOT_VERIFIED);
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException(
        TWO_FACTOR_MESSAGES.INVALID_CREDENTIALS,
      );
    }

    const security = await securityRepository
      .createQueryBuilder('security')
      .where('security.userId = :userId', { userId })
      .setLock('pessimistic_write')
      .getOne();

    if (!security || !security.twoFactorEnabled) {
      throw new BadRequestException(TWO_FACTOR_MESSAGES.NOT_ENABLED);
    }

    // Disable two-factor authentication.
    security.twoFactorEnabled = false;

    // Remove TOTP secrets.
    security.twoFactorSecret = null;
    security.pendingTwoFactorSecret = null;

    // Clear setup information.
    security.setupExpiresAt = null;
    security.setupAuthVersion = 0;

    // Delete all recovery codes.
    security.recoveryCodes = [];

    // Invalidate outstanding login challenges.
    security.loginChallengeHash = null;
    security.loginChallengeExpiresAt = null;
    security.loginChallengeAttempts = 0;
    security.loginChallengeAuthVersion = 0;

    // Reset security attempt counters.
    security.failedAttempts = 0;
    security.blockedUntil = null;

    // Clear TOTP replay-protection information.
    security.lastUsedTotpStep = null;
    security.lastUsedAt = null;

    // Invalidate existing authentication sessions.
    user.authVersion += 1;
    user.refreshTokenHash = null;

    await userRepository.save(user);
    await securityRepository.save(security);
  });

  return {
    enabled: false,
  };
}


async verifyTwoFactorLogin(dto: VerifyTwoFactorLoginDto) {
  const challengeHash =
    this.twoFactorAuthHelper.hashLoginChallenge(
      dto.loginChallenge,
    );

  const result = await this.dataSource.transaction(async (manager) => {
    const securityRepository = manager.getRepository(UserSecurity);
    const userRepository = manager.getRepository(User);

    const security = await securityRepository
      .createQueryBuilder('security')
      .addSelect('security.loginChallengeHash')
      .addSelect('security.twoFactorSecret')
      .addSelect('security.recoveryCodes')
      .where('security.loginChallengeHash = :challengeHash', {
        challengeHash,
      })
      .setLock('pessimistic_write')
      .getOne();

    if (!security) {
      return { status: 'INVALID_CHALLENGE' as const };
    }

    if (
      security.blockedUntil &&
      security.blockedUntil.getTime() > Date.now()
    ) {
      return { status: 'BLOCKED' as const };
    }

    if (
      !security.loginChallengeExpiresAt ||
      security.loginChallengeExpiresAt.getTime() <= Date.now()
    ) {
      security.loginChallengeHash = null;
      security.loginChallengeExpiresAt = null;
      security.loginChallengeAttempts = 0;

      await securityRepository.save(security);

      return { status: 'EXPIRED' as const };
    }

    const user = await userRepository
      .createQueryBuilder('user')
      .addSelect('user.refreshTokenHash')
      .where('user.id = :userId', {
        userId: security.userId,
      })
      .setLock('pessimistic_write')
      .getOne();

    if (!user) {
      return { status: 'INVALID_CHALLENGE' as const };
    }

    if (
      security.loginChallengeAuthVersion !== user.authVersion
    ) {
      security.loginChallengeHash = null;
      security.loginChallengeExpiresAt = null;

      await securityRepository.save(security);

      return { status: 'INVALID_CHALLENGE' as const };
    }

    if (!user.isActive) {
      return { status: 'DISABLED' as const };
    }

    if (!user.isVerified) {
      return { status: 'EMAIL_NOT_VERIFIED' as const };
    }

    if (
      !security.twoFactorEnabled ||
      !security.twoFactorSecret
    ) {
      return { status: 'INVALID_CHALLENGE' as const };
    }

    if (security.loginChallengeAttempts >= 5) {
      security.blockedUntil = new Date(
        Date.now() + 15 * 60 * 1000,
      );

      security.loginChallengeHash = null;
      security.loginChallengeExpiresAt = null;

      await securityRepository.save(security);

      return { status: 'BLOCKED' as const };
    }

    let isCodeValid = false;
    let usedTotpStep: number | null = null;
    let usedRecoveryCodeIndex = -1;

    if (/^\d{6}$/.test(dto.code)) {
      const secret = this.twoFactorAuthHelper.decryptSecret(
        security.twoFactorSecret,
      );

      const delta = this.twoFactorAuthHelper.verifyTotp(
        dto.code,
        secret,
      );

      if (delta !== null) {
        const currentTotpStep = Math.floor(Date.now() / 30000);
        const candidateStep = currentTotpStep + delta;

        const lastUsedStep = security.lastUsedTotpStep
          ? Number(security.lastUsedTotpStep)
          : -1;

        if (candidateStep > lastUsedStep) {
          isCodeValid = true;
          usedTotpStep = candidateStep;
        }
      }
    } else {
      for (
        let index = 0;
        index < security.recoveryCodes.length;
        index++
      ) {
        const matches =
          await this.twoFactorAuthHelper.verifyRecoveryCode(
            dto.code,
            security.recoveryCodes[index],
          );

        if (matches) {
          isCodeValid = true;
          usedRecoveryCodeIndex = index;
          break;
        }
      }
    }

    if (!isCodeValid) {
      security.loginChallengeAttempts += 1;

      if (security.loginChallengeAttempts >= 5) {
        security.blockedUntil = new Date(
          Date.now() + 15 * 60 * 1000,
        );

        security.loginChallengeHash = null;
        security.loginChallengeExpiresAt = null;
      }

      await securityRepository.save(security);

      return {
        status:
          security.loginChallengeAttempts >= 5
            ? 'BLOCKED' as const
            : 'INVALID_CODE' as const,
      };
    }

    // A recovery code can only be used once.
    if (usedRecoveryCodeIndex !== -1) {
      security.recoveryCodes.splice(
        usedRecoveryCodeIndex,
        1,
      );
    }

    // Record the TOTP time-step to prevent replay.
    if (usedTotpStep !== null) {
      security.lastUsedTotpStep = String(usedTotpStep);
      security.lastUsedAt = new Date();
    }

    // Consume the login challenge.
    security.loginChallengeHash = null;
    security.loginChallengeExpiresAt = null;
    security.loginChallengeAttempts = 0;

    security.failedAttempts = 0;
    security.blockedUntil = null;

    user.lastLoginAt = new Date();

    const accessToken =
      await this.jwtHelper.generateAccessToken(user);

    const refreshToken =
      await this.jwtHelper.generateRefreshToken(user);

    user.refreshTokenHash = await bcrypt.hash(
      refreshToken,
      12,
    );

    await securityRepository.save(security);
    await userRepository.save(user);

    return {
      status: 'SUCCESS' as const,
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
      },
      accessToken,
      refreshToken,
    };
  });

  if (result.status === 'INVALID_CHALLENGE') {
    throw new UnauthorizedException(
      TWO_FACTOR_MESSAGES.LOGIN_CHALLENGE_INVALID,
    );
  }

  if (result.status === 'EXPIRED') {
    throw new UnauthorizedException(
      TWO_FACTOR_MESSAGES.LOGIN_CHALLENGE_EXPIRED,
    );
  }

  if (result.status === 'DISABLED') {
    throw new UnauthorizedException(
      TWO_FACTOR_MESSAGES.ACCOUNT_DISABLED,
    );
  }

  if (result.status === 'EMAIL_NOT_VERIFIED') {
    throw new UnauthorizedException(
      TWO_FACTOR_MESSAGES.ACCOUNT_NOT_VERIFIED,
    );
  }

  if (result.status === 'INVALID_CODE') {
    throw new UnauthorizedException(
      TWO_FACTOR_MESSAGES.INVALID_CODE,
    );
  }

  if (result.status === 'BLOCKED') {
    throw new HttpException(
      TWO_FACTOR_MESSAGES.TOO_MANY_ATTEMPTS,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  if (result.status !== 'SUCCESS') {
    throw new UnauthorizedException(
      TWO_FACTOR_MESSAGES.LOGIN_CHALLENGE_INVALID,
    );
  }

  return {
    message: TWO_FACTOR_MESSAGES.LOGIN_SUCCESSFUL,
    user: result.user,
    tokens: {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  };
}




}
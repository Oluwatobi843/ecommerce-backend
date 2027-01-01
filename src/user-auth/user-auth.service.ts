import {
  Injectable,
  BadRequestException,
  ConflictException,
  UnauthorizedException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';

import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';

import { MailService } from '../mail/mail.service';
import { JwtHelper } from './helper/jwt-helper';

import { User } from './entities/user.entity';
import { EmailVerification } from './entities/email-verification.entity';

import { ChangeEmailDto } from './dto/change-email.dto';
import { VerifyChangeEmailDto } from './dto/verify-change-email.dto';

import { UserRole } from './enum/user-role';
import { OtpPurpose } from './enum/otp-purpose';


import { ResetPasswordDto } from './dto/reset-password.dto';

import { UserHelper } from './helper/user-function';
import { OtpHelper } from './helper/otp.helper';
import { USER_MESSAGES } from './helper/user-message';
import { TWO_FACTOR_MESSAGES } from '../two-factor-auth/helper/two-factor-auth.messages';
import { RegisterDto } from './dto/register.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResendOtpDto } from './dto/resend-otp.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RequestPasswordResetDto } from './dto/request-password-reset.dto';
import { VerifyPasswordResetOtpDto } from './dto/verify-password-reset-otp.dto';

import { TwoFactorAuthService } from '../two-factor-auth/two-factor-auth.service';


@Injectable()
export class UserAuthService {
  constructor(
    private readonly mailService: MailService,
    private readonly dataSource: DataSource,
    private readonly userHelper: UserHelper,
    private readonly otpHelper: OtpHelper,
    private readonly jwtHelper: JwtHelper,
    private readonly twoFactorAuthService: TwoFactorAuthService,
  ) {}


async register(registerDto: RegisterDto) {
  const email = this.userHelper.normalizeEmail(registerDto.email);
  const firstName = this.userHelper.normalizeName(registerDto.firstName);
  const lastName = this.userHelper.normalizeName(registerDto.lastName);

  const existingUser = await this.dataSource
    .getRepository(User)
    .findOne({
      where: { email },
    });

  if (existingUser) {
    throw new ConflictException(USER_MESSAGES.EMAIL_ALREADY_EXISTS);
  }

  const passwordHash = await bcrypt.hash(registerDto.password, 12);

  const otp = this.otpHelper.generateOtp();
  const otpHash = await this.otpHelper.hashOtp(otp);

  const expirationMinutes = this.otpHelper.otpExpirationMinutes;

  const expiresAt = new Date(
    Date.now() + expirationMinutes * 60 * 1000,
  );

  const savedUser = await this.dataSource.transaction(async (manager) => {
    const userRepository = manager.getRepository(User);
    const verificationRepository =
      manager.getRepository(EmailVerification);

    const user = userRepository.create({
      firstName,
      lastName,
      email,
      password: passwordHash,
      role: UserRole.CUSTOMER,
      isVerified: false,
      isActive: true,
    });

    const createdUser = await userRepository.save(user);

    const verification = verificationRepository.create({
      userId: createdUser.id,
      purpose: OtpPurpose.EMAIL_VERIFICATION,
      otpHash,
      expiresAt,
      attempts: 0,
      lastSentAt: new Date(),
    });

    await verificationRepository.save(verification);

    return createdUser;
  });

  const registrationToken =
    await this.jwtHelper.generateRegistrationToken(savedUser);

  try {
    await this.mailService.sendEmailVerification(
      email,
      firstName,
      otp,
      expirationMinutes,
    );
  } catch {
    throw new BadRequestException(
      'Your account was created, but the verification email could not be sent. Please request another code.',
    );
  }

  return {
    message: USER_MESSAGES.REGISTRATION_SUCCESSFUL,
    email,
    registrationToken,
    requiresEmailVerification: true,
  };
}



async verifyEmail(verifyOtpDto: VerifyOtpDto) {
  const email = this.userHelper.normalizeEmail(verifyOtpDto.email);

  const result = await this.dataSource.transaction(async (manager) => {
    const userRepository = manager.getRepository(User);
    const verificationRepository = manager.getRepository(EmailVerification);

    const user = await userRepository.findOne({
      where: { email },
      lock: { mode: 'pessimistic_write' },
    });

    if (!user) {
      return 'INVALID';
    }

    if (user.isVerified) {
      return 'ALREADY_VERIFIED';
    }

    const verification = await verificationRepository
      .createQueryBuilder('verification')
      .addSelect('verification.otpHash')
      .where('verification.userId = :userId', { userId: user.id })
      .andWhere('verification.purpose = :purpose', {
        purpose: OtpPurpose.EMAIL_VERIFICATION,
      })
      .setLock('pessimistic_write')
      .getOne();

    if (!verification) {
      return 'INVALID';
    }

    if (this.otpHelper.isOtpExpired(verification.expiresAt)) {
      await verificationRepository.remove(verification);
      return 'EXPIRED';
    }

    if (verification.attempts >= this.otpHelper.maxVerificationAttempts) {
      await verificationRepository.remove(verification);
      return 'MAX_ATTEMPTS';
    }

    const isValidOtp = await this.otpHelper.verifyOtp(
      verifyOtpDto.otp,
      verification.otpHash,
    );

    if (!isValidOtp) {
      verification.attempts += 1;

      if (verification.attempts >= this.otpHelper.maxVerificationAttempts) {
        await verificationRepository.remove(verification);
        return 'MAX_ATTEMPTS';
      }

      await verificationRepository.save(verification);
      return 'INVALID';
    }

    user.isVerified = true;

    await userRepository.save(user);
    await verificationRepository.remove(verification);

    return 'SUCCESS';
  });

  if (result === 'EXPIRED') {
    throw new BadRequestException(USER_MESSAGES.OTP_EXPIRED);
  }

  if (result === 'MAX_ATTEMPTS') {
    throw new BadRequestException(
      'Maximum verification attempts exceeded. Please request a new OTP.',
    );
  }

  if (result === 'ALREADY_VERIFIED') {
    throw new BadRequestException('Email address has already been verified.');
  }

  if (result !== 'SUCCESS') {
    throw new BadRequestException(USER_MESSAGES.OTP_INVALID);
  }

  return {
    message: USER_MESSAGES.EMAIL_VERIFICATION_SUCCESSFUL,
    email,
    isVerified: true,
  };
}


async resendVerificationOtp(resendOtpDto: ResendOtpDto) {
  const email = this.userHelper.normalizeEmail(resendOtpDto.email);

  const expirationMinutes = this.otpHelper.otpExpirationMinutes;

  const result = await this.dataSource.transaction(async (manager) => {
    const userRepository = manager.getRepository(User);
    const verificationRepository = manager.getRepository(EmailVerification);

    const user = await userRepository.findOne({
      where: { email },
      lock: { mode: 'pessimistic_write' },
    });

    if (!user || user.isVerified || !user.isActive) {
      return null;
    }

    const verification = await verificationRepository
      .createQueryBuilder('verification')
      .where('verification.userId = :userId', { userId: user.id })
      .andWhere('verification.purpose = :purpose', {
        purpose: OtpPurpose.EMAIL_VERIFICATION,
      })
      .setLock('pessimistic_write')
      .getOne();

    if (
      verification &&
      this.otpHelper.isResendCooldownActive(verification.lastSentAt)
    ) {
      return null;
    }

    // Generate and hash the OTP only after validation and cooldown checks.
    const otp = this.otpHelper.generateOtp();
    const otpHash = await this.otpHelper.hashOtp(otp);

    const expiresAt = new Date(
      Date.now() + expirationMinutes * 60 * 1000,
    );

    if (verification) {
      await verificationRepository.remove(verification);
    }

    const newVerification = verificationRepository.create({
      userId: user.id,
      purpose: OtpPurpose.EMAIL_VERIFICATION,
      otpHash,
      expiresAt,
      attempts: 0,
      lastSentAt: new Date(),
    });

    await verificationRepository.save(newVerification);

    return {
      firstName: user.firstName,
      otp,
    };
  });

  if (result) {
    try {
      await this.mailService.sendEmailVerification(
        email,
        result.firstName,
        result.otp,
        expirationMinutes,
      );
    } catch {
      // Keep the response generic to avoid exposing account existence.
      // The user can retry after the resend cooldown.
    }
  }

  return {
    message: USER_MESSAGES.OTP_SENT,
  };
}


async login(loginDto: LoginDto) {
  const email = this.userHelper.normalizeEmail(loginDto.email);

  const maxFailedAttempts = 5;
  const lockoutDurationMinutes = 15;

  const result = await this.dataSource.transaction(async (manager) => {
    const userRepository = manager.getRepository(User);

    const user = await userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .addSelect('user.refreshTokenHash')
      .where('user.email = :email', { email })
      .setLock('pessimistic_write')
      .getOne();

    if (!user) {
      return { status: 'INVALID_CREDENTIALS' };
    }

    if (
      user.loginBlockedUntil &&
      user.loginBlockedUntil.getTime() > Date.now()
    ) {
      return { status: 'BLOCKED' };
    }

    if (user.loginBlockedUntil) {
      user.loginBlockedUntil = null;
      user.failedLoginAttempts = 0;
    }

    const passwordMatches = await bcrypt.compare(
      loginDto.password,
      user.password,
    );

    if (!passwordMatches) {
      user.failedLoginAttempts += 1;

      if (user.failedLoginAttempts >= maxFailedAttempts) {
        user.loginBlockedUntil = new Date(
          Date.now() + lockoutDurationMinutes * 60 * 1000,
        );

        await userRepository.save(user);

        return { status: 'BLOCKED' };
      }

      await userRepository.save(user);

      return { status: 'INVALID_CREDENTIALS' };
    }

    if (!user.isActive) {
      return { status: 'DISABLED' };
    }

    if (!user.isVerified) {
      return { status: 'EMAIL_NOT_VERIFIED' };
    }

    const twoFactorChallenge =
  await this.twoFactorAuthService.createLoginChallengeIfRequired(
    user,
    manager,
  );

if (twoFactorChallenge) {
  return {
    status: 'TWO_FACTOR_REQUIRED' as const,
    challenge: twoFactorChallenge,
  };
}

    user.failedLoginAttempts = 0;
    user.loginBlockedUntil = null;
    user.lastLoginAt = new Date();

    const accessToken = await this.jwtHelper.generateAccessToken(user);
    const refreshToken = await this.jwtHelper.generateRefreshToken(user);

    user.refreshTokenHash = await bcrypt.hash(refreshToken, 12);

    await userRepository.save(user);

    return {
      status: 'SUCCESS',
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

 
if (result.status === 'INVALID_CREDENTIALS') {
  throw new UnauthorizedException(USER_MESSAGES.INVALID_CREDENTIALS);
}

if (result.status === 'BLOCKED') {
 throw new HttpException(
  USER_MESSAGES.ACCOUNT_TEMPORARILY_BLOCKED,
  HttpStatus.TOO_MANY_REQUESTS,
);
}

if (result.status === 'DISABLED') {
  throw new UnauthorizedException(
    USER_MESSAGES.ACCOUNT_DISABLED,
  );
}

if (result.status === 'EMAIL_NOT_VERIFIED') {
  throw new UnauthorizedException(
    USER_MESSAGES.EMAIL_NOT_VERIFIED,
  );
}

if (
  result.status === 'TWO_FACTOR_REQUIRED' &&
  result.challenge
) {
  return {
    message: TWO_FACTOR_MESSAGES.LOGIN_CHALLENGE_REQUIRED,
    requiresTwoFactor: true,
    loginChallenge: result.challenge.loginChallenge,
    expiresAt: result.challenge.expiresAt,
  };
}

if (result.status !== 'SUCCESS') {
  throw new UnauthorizedException(
    USER_MESSAGES.INVALID_CREDENTIALS,
  );
}

  return {
    message: USER_MESSAGES.LOGIN_SUCCESSFUL,
    user: result.user,
    tokens: {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  };
}

  async refreshToken(refreshTokenDto: RefreshTokenDto) {
    let payload;

    try {
      payload = await this.jwtHelper.verifyRefreshToken(
        refreshTokenDto.refreshToken,
      );
    } catch {
      throw new BadRequestException(USER_MESSAGES.INVALID_TOKEN);
    }

    const result = await this.dataSource.transaction(async (manager) => {
      const userRepository = manager.getRepository(User);

      const user = await userRepository
        .createQueryBuilder('user')
        .addSelect('user.refreshTokenHash')
        .where('user.id = :id', { id: payload.sub })
        .setLock('pessimistic_write')
        .getOne();

      if (!user || !user.isActive || !user.isVerified) {
        return null;
      }

      if (user.authVersion !== payload.authVersion) {
        return null;
      }

      if (!user.refreshTokenHash) {
        return null;
      }

      const tokenMatches = await bcrypt.compare(
        refreshTokenDto.refreshToken,
        user.refreshTokenHash,
      );

      if (!tokenMatches) {
        return null;
      }

      const newAccessToken = await this.jwtHelper.generateAccessToken(user);
      const newRefreshToken = await this.jwtHelper.generateRefreshToken(user);

      user.refreshTokenHash = await bcrypt.hash(newRefreshToken, 12);

      await userRepository.save(user);

      return {
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
      };
    });

    if (!result) {
     throw new UnauthorizedException(USER_MESSAGES.INVALID_TOKEN);
    }

    return {
      message: 'Tokens refreshed successfully.',
      tokens: result,
    };
  }

async logout(refreshTokenDto: RefreshTokenDto) {
  let payload;

  try {
    payload = await this.jwtHelper.verifyRefreshToken(
      refreshTokenDto.refreshToken,
    );
  } catch {
    throw new BadRequestException(USER_MESSAGES.INVALID_TOKEN);
  }

  const loggedOut = await this.dataSource.transaction(async (manager) => {
    const userRepository = manager.getRepository(User);

    const user = await userRepository
      .createQueryBuilder('user')
      .addSelect('user.refreshTokenHash')
      .where('user.id = :id', { id: payload.sub })
      .setLock('pessimistic_write')
      .getOne();

    if (
      !user ||
      !user.refreshTokenHash ||
      user.authVersion !== payload.authVersion
    ) {
      return false;
    }

    const tokenMatches = await bcrypt.compare(
      refreshTokenDto.refreshToken,
      user.refreshTokenHash,
    );

    if (!tokenMatches) {
      return false;
    }

 user.refreshTokenHash = null;
user.authVersion += 1;

await userRepository.save(user);

    return true;
  });

  if (!loggedOut) {
    throw new BadRequestException(USER_MESSAGES.INVALID_TOKEN);
  }

  return {
    message: USER_MESSAGES.LOGOUT_SUCCESSFUL,
  };
}


async requestPasswordReset(
  requestPasswordResetDto: RequestPasswordResetDto,
) {
  const email = this.userHelper.normalizeEmail(
    requestPasswordResetDto.email,
  );

  const expirationMinutes = this.otpHelper.otpExpirationMinutes;

  const result = await this.dataSource.transaction(async (manager) => {
    const userRepository = manager.getRepository(User);
    const verificationRepository = manager.getRepository(EmailVerification);

    const user = await userRepository.findOne({
      where: { email },
      lock: { mode: 'pessimistic_write' },
    });

    if (!user || !user.isVerified || !user.isActive) {
      return null;
    }

    const existingVerification = await verificationRepository.findOne({
      where: {
        userId: user.id,
        purpose: OtpPurpose.PASSWORD_RESET,
      },
    });

    if (
      existingVerification &&
      this.otpHelper.isResendCooldownActive(
        existingVerification.lastSentAt,
      )
    ) {
      return null;
    }

    // Generate and hash the OTP only after validation and cooldown checks.
    const otp = this.otpHelper.generateOtp();
    const otpHash = await this.otpHelper.hashOtp(otp);

    const expiresAt = new Date(
      Date.now() + expirationMinutes * 60 * 1000,
    );

    if (existingVerification) {
      await verificationRepository.remove(existingVerification);
    }

    const verification = verificationRepository.create({
      userId: user.id,
      purpose: OtpPurpose.PASSWORD_RESET,
      otpHash,
      expiresAt,
      attempts: 0,
      lastSentAt: new Date(),
    });

    await verificationRepository.save(verification);

    return {
      firstName: user.firstName,
      otp,
    };
  });

  if (result) {
    try {
      await this.mailService.sendPasswordResetEmail(
        email,
        result.firstName,
        result.otp,
        expirationMinutes,
      );
    } catch {
      // Keep the response generic to avoid revealing account existence.
    }
  }

  return {
    message:
      'If an eligible account exists, password reset instructions will be sent.',
  };
}


async verifyPasswordResetOtp(
  verifyPasswordResetOtpDto: VerifyPasswordResetOtpDto,
) {
  const email = this.userHelper.normalizeEmail(
    verifyPasswordResetOtpDto.email,
  );

  const { otp } = verifyPasswordResetOtpDto;

  const result = await this.dataSource.transaction(async (manager) => {
    const userRepository = manager.getRepository(User);
    const verificationRepository =
      manager.getRepository(EmailVerification);

    const user = await userRepository.findOne({
      where: { email },
      lock: { mode: 'pessimistic_write' },
    });

    if (!user || !user.isVerified || !user.isActive) {
      return { status: 'INVALID' as const };
    }

    const verification = await verificationRepository
      .createQueryBuilder('verification')
      .addSelect('verification.otpHash')
      .where('verification.userId = :userId', {
        userId: user.id,
      })
      .andWhere('verification.purpose = :purpose', {
        purpose: OtpPurpose.PASSWORD_RESET,
      })
      .setLock('pessimistic_write')
      .getOne();

    if (!verification) {
      return { status: 'INVALID' as const };
    }

    if (this.otpHelper.isOtpExpired(verification.expiresAt)) {
      await verificationRepository.remove(verification);
      return { status: 'EXPIRED' as const };
    }

    if (
      verification.attempts >=
      this.otpHelper.maxVerificationAttempts
    ) {
      await verificationRepository.remove(verification);
      return { status: 'MAX_ATTEMPTS' as const };
    }

    const isValid = await this.otpHelper.verifyOtp(
      otp,
      verification.otpHash,
    );

    if (!isValid) {
      verification.attempts += 1;

      if (
        verification.attempts >=
        this.otpHelper.maxVerificationAttempts
      ) {
        await verificationRepository.remove(verification);
        return { status: 'MAX_ATTEMPTS' as const };
      }

      await verificationRepository.save(verification);
      return { status: 'INVALID' as const };
    }

    await verificationRepository.remove(verification);

    return {
      status: 'SUCCESS' as const,
      user,
    };
  });

  if (result.status === 'EXPIRED') {
    throw new BadRequestException(USER_MESSAGES.OTP_EXPIRED);
  }

  if (result.status === 'MAX_ATTEMPTS') {
    throw new BadRequestException(
      'Maximum OTP verification attempts exceeded. Request a new code.',
    );
  }

  if (result.status === 'INVALID') {
    throw new BadRequestException(USER_MESSAGES.OTP_INVALID);
  }

  const resetToken = await this.jwtHelper.generatePasswordResetToken(
    result.user,
  );

  return {
    message: 'Password reset code verified successfully.',
    resetToken,
    expiresIn: '10 minutes',
  };
}

async resetPassword(resetPasswordDto: ResetPasswordDto) {
  const { resetToken, newPassword, confirmPassword } =
    resetPasswordDto;

  if (newPassword !== confirmPassword) {
    throw new BadRequestException(
      USER_MESSAGES.PASSWORDS_DO_NOT_MATCH,
    );
  }

  let payload;

  try {
    payload =
      await this.jwtHelper.verifyPasswordResetToken(resetToken);
  } catch {
    throw new UnauthorizedException(USER_MESSAGES.INVALID_TOKEN);
  }

  const hashedPassword = await bcrypt.hash(newPassword, 12);

  const passwordUpdated = await this.dataSource.transaction(
    async (manager) => {
      const userRepository = manager.getRepository(User);

      const user = await userRepository
        .createQueryBuilder('user')
        .addSelect('user.refreshTokenHash')
        .setLock('pessimistic_write')
        .where('user.id = :userId', {
          userId: payload.sub,
        })
        .getOne();

      if (
        !user ||
        !user.isActive ||
        !user.isVerified ||
        user.authVersion !== payload.authVersion
      ) {
        return false;
      }

      user.password = hashedPassword;
      user.authVersion += 1;
      user.refreshTokenHash = null;
      user.failedLoginAttempts = 0;
      user.loginBlockedUntil = null;

      await userRepository.save(user);

      return true;
    },
  );

  if (!passwordUpdated) {
    throw new UnauthorizedException(USER_MESSAGES.INVALID_TOKEN);
  }

  return {
    message: USER_MESSAGES.PASSWORD_RESET_SUCCESSFUL,
  };
}



async changeEmail(
  userId: string,
  changeEmailDto: ChangeEmailDto,
) {
  const newEmail = this.userHelper.normalizeEmail(
    changeEmailDto.newEmail,
  );

  const otp = this.otpHelper.generateOtp();
  const otpHash = await this.otpHelper.hashOtp(otp);

  const expirationMinutes = this.otpHelper.otpExpirationMinutes;

  const expiresAt = new Date(
    Date.now() + expirationMinutes * 60 * 1000,
  );

  const result = await this.dataSource.transaction(async (manager) => {
    const userRepository = manager.getRepository(User);
    const verificationRepository =
      manager.getRepository(EmailVerification);

    const user = await userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.id = :userId', { userId })
      .setLock('pessimistic_write')
      .getOne();

    if (!user || !user.isActive || !user.isVerified) {
      return { status: 'INVALID_USER' as const };
    }

    const passwordIsValid = await bcrypt.compare(
      changeEmailDto.currentPassword,
      user.password,
    );

    if (!passwordIsValid) {
      return { status: 'INVALID_PASSWORD' as const };
    }

    if (user.email === newEmail) {
      return { status: 'SAME_EMAIL' as const };
    }

    const existingUser = await userRepository.findOne({
      where: { email: newEmail },
    });

    if (existingUser) {
      return { status: 'EMAIL_EXISTS' as const };
    }

    const existingVerification = await verificationRepository
      .createQueryBuilder('verification')
      .where('verification.userId = :userId', { userId })
      .andWhere('verification.purpose = :purpose', {
        purpose: OtpPurpose.CHANGE_EMAIL,
      })
      .setLock('pessimistic_write')
      .getOne();

    if (
      existingVerification &&
      this.otpHelper.isResendCooldownActive(
        existingVerification.lastSentAt,
      )
    ) {
      return { status: 'COOLDOWN' as const };
    }

    if (existingVerification) {
      await verificationRepository.remove(existingVerification);
    }

    const verification = verificationRepository.create({
      userId,
      purpose: OtpPurpose.CHANGE_EMAIL,
      otpHash,
      pendingEmail: newEmail,
      expiresAt,
      attempts: 0,
      lastSentAt: new Date(),
    });

    await verificationRepository.save(verification);

    return {
      status: 'SUCCESS' as const,
      firstName: user.firstName,
    };
  });

  if (result.status === 'INVALID_USER') {
    throw new UnauthorizedException('Authentication required.');
  }

  if (result.status === 'INVALID_PASSWORD') {
    throw new UnauthorizedException('Current password is incorrect.');
  }

  if (result.status === 'SAME_EMAIL') {
    throw new BadRequestException(
      'The new email address is already your current email address.',
    );
  }

  if (result.status === 'EMAIL_EXISTS') {
    throw new ConflictException(
      USER_MESSAGES.EMAIL_ALREADY_EXISTS,
    );
  }

  if (result.status === 'COOLDOWN') {
    throw new BadRequestException(
      'Please wait before requesting another email verification code.',
    );
  }

  try {
    await this.mailService.sendChangeEmailOtp(
      newEmail,
      result.firstName,
      otp,
      expirationMinutes,
    );
  } catch {
    await this.dataSource
      .getRepository(EmailVerification)
      .delete({
        userId,
        purpose: OtpPurpose.CHANGE_EMAIL,
        pendingEmail: newEmail,
        otpHash,
      });

    throw new BadRequestException(
      'Your email change request could not be sent. Please try again.',
    );
  }

  return {
    message: 'Email verification code sent to your new email address.',
    newEmail,
    expiresIn: `${expirationMinutes} minutes`,
  };
}


async verifyChangeEmail(
  userId: string,
  verifyChangeEmailDto: VerifyChangeEmailDto,
) {
  const newEmail = this.userHelper.normalizeEmail(
    verifyChangeEmailDto.newEmail,
  );

  let result: {
    status:
      | 'INVALID_USER'
      | 'INVALID'
      | 'EXPIRED'
      | 'MAX_ATTEMPTS'
      | 'EMAIL_EXISTS'
      | 'SUCCESS';
    oldEmail?: string;
    newEmail?: string;
  };

  try {
    result = await this.dataSource.transaction(async (manager) => {
      const userRepository = manager.getRepository(User);
      const verificationRepository =
        manager.getRepository(EmailVerification);

      const user = await userRepository.findOne({
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!user || !user.isActive || !user.isVerified) {
        return { status: 'INVALID_USER' as const };
      }

      const verification = await verificationRepository
        .createQueryBuilder('verification')
        .addSelect('verification.otpHash')
        .where('verification.userId = :userId', { userId })
        .andWhere('verification.purpose = :purpose', {
          purpose: OtpPurpose.CHANGE_EMAIL,
        })
        .setLock('pessimistic_write')
        .getOne();

      if (!verification || verification.pendingEmail !== newEmail) {
        return { status: 'INVALID' as const };
      }

      if (this.otpHelper.isOtpExpired(verification.expiresAt)) {
        await verificationRepository.remove(verification);
        return { status: 'EXPIRED' as const };
      }

      if (
        verification.attempts >=
        this.otpHelper.maxVerificationAttempts
      ) {
        await verificationRepository.remove(verification);
        return { status: 'MAX_ATTEMPTS' as const };
      }

      const isValidOtp = await this.otpHelper.verifyOtp(
        verifyChangeEmailDto.otp,
        verification.otpHash,
      );

      if (!isValidOtp) {
        verification.attempts += 1;

        if (
          verification.attempts >=
          this.otpHelper.maxVerificationAttempts
        ) {
          await verificationRepository.remove(verification);
          return { status: 'MAX_ATTEMPTS' as const };
        }

        await verificationRepository.save(verification);
        return { status: 'INVALID' as const };
      }

      const existingUser = await userRepository.findOne({
        where: { email: newEmail },
      });

      if (existingUser && existingUser.id !== userId) {
        await verificationRepository.remove(verification);
        return { status: 'EMAIL_EXISTS' as const };
      }

      const oldEmail = user.email;

      user.email = newEmail;
      user.authVersion += 1;
      user.refreshTokenHash = null;

      await userRepository.save(user);
      await verificationRepository.remove(verification);

      return {
        status: 'SUCCESS' as const,
        oldEmail,
        newEmail,
      };
    });
  } catch (error) {
    const databaseError = error as {
      driverError?: { code?: string };
    };

    if (databaseError.driverError?.code === '23505') {
      throw new ConflictException(
        USER_MESSAGES.EMAIL_ALREADY_EXISTS,
      );
    }

    throw error;
  }

  if (result.status === 'INVALID_USER') {
    throw new UnauthorizedException('Authentication required.');
  }

  if (result.status === 'EXPIRED') {
    throw new BadRequestException(USER_MESSAGES.OTP_EXPIRED);
  }

  if (result.status === 'MAX_ATTEMPTS') {
    throw new BadRequestException(
      'Maximum verification attempts exceeded. Please request a new code.',
    );
  }

  if (result.status === 'EMAIL_EXISTS') {
    throw new ConflictException(
      USER_MESSAGES.EMAIL_ALREADY_EXISTS,
    );
  }

  if (result.status === 'INVALID') {
    throw new BadRequestException(USER_MESSAGES.OTP_INVALID);
  }

  return {
    message: 'Your email address has been changed successfully.',
    email: result.newEmail,
  };
}

}
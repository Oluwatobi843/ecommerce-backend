import {
  Injectable,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';

import { MailService } from '../mail/mail.service';

import { User } from './entities/user.entity';
import { EmailVerification } from './entities/email-verification.entity';

import { RegisterDto } from './dto/register.dto';

import { UserRole } from './enum/user-role';
import { OtpPurpose } from './enum/otp-purpose';

import { UserHelper } from './helper/user-function';
import { OtpHelper } from './helper/otp.helper';
import { USER_MESSAGES } from './helper/user-message';

@Injectable()
export class UserAuthService {
  constructor(
    private readonly mailService: MailService,
    private readonly dataSource: DataSource,
    private readonly userHelper: UserHelper,
    private readonly otpHelper: OtpHelper,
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

  await this.dataSource.transaction(async (manager) => {
    const userRepository = manager.getRepository(User);
    const verificationRepository = manager.getRepository(EmailVerification);

    const user = userRepository.create({
      firstName,
      lastName,
      email,
      password: passwordHash,
      role: UserRole.CUSTOMER,
      isVerified: false,
      isActive: true,
    });

    const savedUser = await userRepository.save(user);

    const verification = verificationRepository.create({
      userId: savedUser.id,
      purpose: OtpPurpose.EMAIL_VERIFICATION,
      otpHash,
      expiresAt,
      attempts: 0,
      lastSentAt: new Date(),
    });

    await verificationRepository.save(verification);
  });

  try {
    await this.mailService.sendEmailVerification(
      email,
      firstName,
      otp,
      expirationMinutes,
    );
  } catch {
    // The registration and OTP remain stored.
    // The user can request another verification code.
    throw new BadRequestException(
      'Your account was created, but the verification email could not be sent. Please request another code.',
    );
  }

  return {
    message: USER_MESSAGES.REGISTRATION_SUCCESSFUL,
    email,
    requiresEmailVerification: true,
  };
}

}
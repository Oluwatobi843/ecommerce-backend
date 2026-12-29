
import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';

@Injectable()
export class OtpHelper {
  private readonly saltRounds = 12;

  readonly otpExpirationMinutes = 10;
  readonly resendCooldownSeconds = 60;
  readonly maxVerificationAttempts = 5;

  generateOtp(): string {
    return randomInt(100000, 1000000).toString();
  }

  async hashOtp(otp: string): Promise<string> {
    if (!/^\d{6}$/.test(otp)) {
      throw new Error('OTP must contain exactly 6 digits.');
    }

    return bcrypt.hash(otp, this.saltRounds);
  }

  async verifyOtp(
    otp: string,
    otpHash: string,
  ): Promise<boolean> {
    if (!/^\d{6}$/.test(otp) || !otpHash) {
      return false;
    }

    return bcrypt.compare(otp, otpHash);
  }

  isOtpExpired(expiresAt: Date): boolean {
    return Date.now() >= expiresAt.getTime();
  }

  isResendCooldownActive(lastSentAt: Date | null): boolean {
    if (!lastSentAt) {
      return false;
    }

    const elapsedSeconds =
      (Date.now() - lastSentAt.getTime()) / 1000;

    return elapsedSeconds < this.resendCooldownSeconds;
  }
}

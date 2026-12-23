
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
    return bcrypt.hash(otp, this.saltRounds);
  }

  async verifyOtp(
    otp: string,
    otpHash: string,
  ): Promise<boolean> {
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

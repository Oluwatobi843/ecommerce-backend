import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { authenticator } from 'otplib';
import * as QRCode from 'qrcode';
import * as bcrypt from 'bcrypt';
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from 'crypto';

@Injectable()
export class TwoFactorAuthHelper {
  private readonly algorithm = 'aes-256-gcm';

  constructor(private readonly configService: ConfigService) {}

  private getEncryptionKey(): Buffer {
    const key = this.configService.get<string>(
      'TWO_FACTOR_ENCRYPTION_KEY',
    );

    if (!key || !/^[a-fA-F0-9]{64}$/.test(key)) {
      throw new InternalServerErrorException(
        'Two-factor encryption key is not configured correctly.',
      );
    }

    return Buffer.from(key, 'hex');
  }

  generateTotpSecret(): string {
    return authenticator.generateSecret();
  }

  generateOtpAuthUrl(
    email: string,
    secret: string,
    issuer = 'E-commerce',
  ): string {
    return authenticator.keyuri(email, issuer, secret);
  }

  async generateQrCode(otpauthUrl: string): Promise<string> {
    return QRCode.toDataURL(otpauthUrl);
  }

  encryptSecret(secret: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv(
      this.algorithm,
      this.getEncryptionKey(),
      iv,
    );

    const encrypted = Buffer.concat([
      cipher.update(secret, 'utf8'),
      cipher.final(),
    ]);

    const authTag = cipher.getAuthTag();

    return [
      iv.toString('hex'),
      authTag.toString('hex'),
      encrypted.toString('hex'),
    ].join(':');
  }

  decryptSecret(encryptedSecret: string): string {
    try {
      const [ivHex, authTagHex, encryptedHex] =
        encryptedSecret.split(':');

      if (!ivHex || !authTagHex || !encryptedHex) {
        throw new Error('Invalid encrypted secret format.');
      }

      const decipher = createDecipheriv(
        this.algorithm,
        this.getEncryptionKey(),
        Buffer.from(ivHex, 'hex'),
      );

      decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(encryptedHex, 'hex')),
        decipher.final(),
      ]);

      return decrypted.toString('utf8');
    } catch {
      throw new InternalServerErrorException(
        'Unable to decrypt two-factor authentication secret.',
      );
    }
  }

  verifyTotp(code: string, secret: string): number | null {
    return authenticator.checkDelta(code, secret);
  }

  generateRecoveryCodes(count = 10): string[] {
    return Array.from({ length: count }, () =>
      randomBytes(6).toString('hex').toUpperCase(),
    );
  }

  async hashRecoveryCode(code: string): Promise<string> {
    return bcrypt.hash(code, 12);
  }

  async verifyRecoveryCode(
    code: string,
    hashedCode: string,
  ): Promise<boolean> {
    return bcrypt.compare(code, hashedCode);
  }

  generateLoginChallenge(): string {
    return randomBytes(32).toString('hex');
  }

  hashLoginChallenge(challenge: string): string {
    return createHash('sha256').update(challenge).digest('hex');
  }

  verifyLoginChallenge(
    challenge: string,
    hashedChallenge: string,
  ): boolean {
    const challengeHash = this.hashLoginChallenge(challenge);

    return (
      challengeHash.length === hashedChallenge.length &&
      Buffer.from(challengeHash, 'hex').equals(
        Buffer.from(hashedChallenge, 'hex'),
      )
    );
  }
}
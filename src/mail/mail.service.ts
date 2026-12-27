
import {
  Injectable,
  InternalServerErrorException,
  Logger,
  Inject,
} from '@nestjs/common';
import type { Transporter } from 'nodemailer';

import { EmailVerificationTemplate } from './templates/email-verification.template';
import { PasswordResetTemplate } from './templates/password-reset.template';
import { ChangeEmailTemplate } from './templates/change-email.template';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    @Inject('BREVO_TRANSPORTER')
    private readonly transporter: Transporter,
  ) {}

  async sendEmail(
    to: string,
    subject: string,
    html: string,
  ): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: {
          name: process.env.MAIL_FROM_NAME ?? 'E-commerce Support',
          address: process.env.MAIL_FROM_ADDRESS ?? '',
        },
        to,
        subject,
        html,
      });

      this.logger.log(`Email successfully sent to ${to}`);
    } catch (error) {
      this.logger.error('Failed to send email', error);

      throw new InternalServerErrorException(
        'Unable to send email at this time.',
      );
    }
  }

  async sendEmailVerification(
    to: string,
    firstName: string,
    otp: string,
    expirationMinutes: number,
  ): Promise<void> {
    const html = EmailVerificationTemplate.generate(
      firstName,
      otp,
      expirationMinutes,
    );

    await this.sendEmail(
      to,
      'Verify Your Email Address',
      html,
    );
  }

  async sendPasswordResetEmail(
    to: string,
    firstName: string,
    otp: string,
    expirationMinutes: number,
  ): Promise<void> {
    const html = PasswordResetTemplate.generate(
      firstName,
      otp,
      expirationMinutes,
    );

    await this.sendEmail(
      to,
      'Reset Your Password',
      html,
    );
  }

  async sendChangeEmailOtp(
    to: string,
    firstName: string,
    otp: string,
    expirationMinutes: number,
  ): Promise<void> {
    const html = ChangeEmailTemplate.generate(
      firstName,
      otp,
      expirationMinutes,
    );

    await this.sendEmail(
      to,
      'Confirm Your New Email Address',
      html,
    );
  }
}

import {
  Injectable,
  InternalServerErrorException,
  Logger,
  Inject,
} from '@nestjs/common';
import type { Transporter } from 'nodemailer';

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
}
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';
import * as nodemailer from 'nodemailer';

@Module({
  imports: [ConfigModule],
  providers: [
    MailService,
    {
      provide: 'BREVO_TRANSPORTER',
      useFactory: (configService: ConfigService) => {
        return nodemailer.createTransport({
          host: configService.getOrThrow<string>('BREVO_SMTP_HOST'),
          port: Number(configService.getOrThrow<string>('BREVO_SMTP_PORT')),
          secure: false,
          auth: {
            user: configService.getOrThrow<string>('BREVO_SMTP_USER'),
            pass: configService.getOrThrow<string>('BREVO_SMTP_KEY'),
          },
        });
      },
      inject: [ConfigService],
    },
  ],
  exports: [MailService],
})
export class MailModule {}
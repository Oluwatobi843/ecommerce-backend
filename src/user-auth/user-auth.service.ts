import { Injectable } from '@nestjs/common';
import { MailService } from '../mail/mail.service';

@Injectable()
export class UserAuthService {
  constructor(
    private readonly mailService: MailService,
  ) {}
}
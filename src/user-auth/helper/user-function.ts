import { Injectable } from '@nestjs/common';

@Injectable()
export class UserHelper {
  normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  normalizeName(name: string): string {
    return name.trim().replace(/\s+/g, ' ');
  }
}
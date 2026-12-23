
import { Injectable, ForbiddenException } from '@nestjs/common';
import { User } from '../entities/user.entity';
import { UserRole } from '../enum/user-role';

@Injectable()
export class ManagerAccessHelper {
  isPlatformAdministrator(user: User): boolean {
    return (
      user.role === UserRole.ADMIN ||
      user.role === UserRole.SUPER_ADMIN
    );
  }

  ensureAccountIsActive(user: User): void {
    if (!user.isActive) {
      throw new ForbiddenException('Your account is disabled.');
    }
  }

  ensurePlatformAdministrator(user: User): void {
    if (!this.isPlatformAdministrator(user)) {
      throw new ForbiddenException(
        'You do not have permission to perform this action.',
      );
    }

    this.ensureAccountIsActive(user);
  }
}

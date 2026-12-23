
import { Injectable } from '@nestjs/common';
import { User } from '../entities/user.entity';

export enum UserOnboardingStatus {
  EMAIL_VERIFICATION_REQUIRED = 'EMAIL_VERIFICATION_REQUIRED',
  PROFILE_SETUP_REQUIRED = 'PROFILE_SETUP_REQUIRED',
  COMPLETED = 'COMPLETED',
}

export interface UserOnboardingState {
  status: UserOnboardingStatus;
  isEmailVerified: boolean;
  requiresProfileSetup: boolean;
}

@Injectable()
export class UserOnboardingHelper {
  getOnboardingState(user: User): UserOnboardingState {
    if (!user.isVerified) {
      return {
        status: UserOnboardingStatus.EMAIL_VERIFICATION_REQUIRED,
        isEmailVerified: false,
        requiresProfileSetup: true,
      };
    }

    return {
      status: UserOnboardingStatus.PROFILE_SETUP_REQUIRED,
      isEmailVerified: true,
      requiresProfileSetup: true,
    };
  }
}

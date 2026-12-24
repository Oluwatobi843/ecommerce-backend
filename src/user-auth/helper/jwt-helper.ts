
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { User } from '../entities/user.entity';

export interface AuthTokenPayload {
  sub: string;
  role: User['role'];
  authVersion: number;
  email?: string;
  tokenType:
    | 'access'
    | 'refresh'
    | 'password-reset'
    | 'registration';
}

@Injectable()
export class JwtHelper {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async generateAccessToken(
    user: Pick<User, 'id' | 'role' | 'authVersion'>,
  ): Promise<string> {
    const payload: AuthTokenPayload = {
      sub: user.id,
      role: user.role,
      authVersion: user.authVersion,
      tokenType: 'access',
    };

    return this.jwtService.signAsync(payload, {
      secret: this.configService.getOrThrow<string>(
        'JWT_ACCESS_SECRET',
      ),
      expiresIn: '15m',
    });
  }

  async generateRefreshToken(
    user: Pick<User, 'id' | 'role' | 'authVersion'>,
  ): Promise<string> {
    const payload: AuthTokenPayload = {
      sub: user.id,
      role: user.role,
      authVersion: user.authVersion,
      tokenType: 'refresh',
    };

    return this.jwtService.signAsync(payload, {
      secret: this.configService.getOrThrow<string>(
        'JWT_REFRESH_SECRET',
      ),
      expiresIn: '7d',
    });
  }

  async verifyAccessToken(
    token: string,
  ): Promise<AuthTokenPayload> {
    const payload = await this.jwtService.verifyAsync<AuthTokenPayload>(
      token,
      {
        secret: this.configService.getOrThrow<string>(
          'JWT_ACCESS_SECRET',
        ),
      },
    );

    if (payload.tokenType !== 'access') {
      throw new UnauthorizedException('Invalid access token');
    }

    return payload;
  }

  async verifyRefreshToken(
    token: string,
  ): Promise<AuthTokenPayload> {
    const payload = await this.jwtService.verifyAsync<AuthTokenPayload>(
      token,
      {
        secret: this.configService.getOrThrow<string>(
          'JWT_REFRESH_SECRET',
        ),
      },
    );

    if (payload.tokenType !== 'refresh') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    return payload;
  }

  async generatePasswordResetToken(
    user: Pick<User, 'id' | 'role' | 'authVersion'>,
  ): Promise<string> {
    const payload: AuthTokenPayload = {
      sub: user.id,
      role: user.role,
      authVersion: user.authVersion,
      tokenType: 'password-reset',
    };

    return this.jwtService.signAsync(payload, {
      secret: this.configService.getOrThrow<string>(
        'JWT_ACCESS_SECRET',
      ),
      expiresIn: '10m',
    });
  }

  async verifyPasswordResetToken(
    token: string,
  ): Promise<AuthTokenPayload> {
    const payload = await this.jwtService.verifyAsync<AuthTokenPayload>(
      token,
      {
        secret: this.configService.getOrThrow<string>(
          'JWT_ACCESS_SECRET',
        ),
      },
    );

    if (payload.tokenType !== 'password-reset') {
      throw new UnauthorizedException(
        'Invalid password reset token',
      );
    }

    return payload;
  }

  async generateRegistrationToken(
    user: Pick<User, 'id' | 'role' | 'authVersion' | 'email'>,
  ): Promise<string> {
    const payload: AuthTokenPayload = {
      sub: user.id,
      role: user.role,
      authVersion: user.authVersion,
      email: user.email,
      tokenType: 'registration',
    };

    return this.jwtService.signAsync(payload, {
      secret: this.configService.getOrThrow<string>(
        'JWT_REGISTRATION_SECRET',
      ),
      expiresIn: '15m',
    });
  }

  async verifyRegistrationToken(
    token: string,
  ): Promise<AuthTokenPayload> {
    const payload = await this.jwtService.verifyAsync<AuthTokenPayload>(
      token,
      {
        secret: this.configService.getOrThrow<string>(
          'JWT_REGISTRATION_SECRET',
        ),
      },
    );

    if (payload.tokenType !== 'registration' || !payload.email) {
      throw new UnauthorizedException(
        'Invalid registration token',
      );
    }

    return payload;
  }
}

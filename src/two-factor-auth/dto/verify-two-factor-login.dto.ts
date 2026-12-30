import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class VerifyTwoFactorLoginDto {
  @IsString()
  @IsNotEmpty()
  loginChallenge: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^(?:\d{6}|[A-Z0-9]{8,12})$/, {
    message: 'Enter a valid authenticator code or recovery code.',
  })
  code: string;
}
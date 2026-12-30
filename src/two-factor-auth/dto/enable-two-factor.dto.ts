import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class EnableTwoFactorDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{6}$/, {
    message: 'Authenticator code must be exactly 6 digits.',
  })
  code: string;
}
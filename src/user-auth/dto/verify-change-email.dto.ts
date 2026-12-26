
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Length,
  Matches,
} from 'class-validator';

export class VerifyChangeEmailDto {
  @IsString()
  @IsNotEmpty()
  registrationToken: string;

  @IsEmail()
  @IsNotEmpty()
  newEmail: string;

  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/)
  otp: string;
}

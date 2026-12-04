
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';

export class ChangeEmailDto {
  @IsString()
  @IsNotEmpty()
  registrationToken: string;

  @IsEmail()
  @IsNotEmpty()
  @MaxLength(255)
  newEmail: string;
}


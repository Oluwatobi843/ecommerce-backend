
import {
  IsEmail,
  IsNotEmpty,
  MaxLength,
} from 'class-validator';

export class ResendOtpDto {
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(255)
  email: string;
}

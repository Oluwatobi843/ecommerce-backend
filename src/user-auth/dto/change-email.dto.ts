
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ChangeEmailDto {
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(255)
  newEmail: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(72)
  currentPassword: string;
}

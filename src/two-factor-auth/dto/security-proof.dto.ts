import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class SecurityProofDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  password: string;
}
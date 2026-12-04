import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';

import { UserAuthService } from './user-auth.service';
import { RegisterDto } from './dto/register.dto';

@Controller('user-auth')
export class UserAuthController {
  constructor(
    private readonly userAuthService: UserAuthService,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() registerDto: RegisterDto) {
    return this.userAuthService.register(registerDto);
  }
}
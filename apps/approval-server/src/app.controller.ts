import { CurrentUsername } from './auth/auth.guard.js';
import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('session')
  session(@CurrentUsername() username: string) {
    return { username };
  }

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}

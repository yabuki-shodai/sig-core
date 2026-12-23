import { SkipJwt } from '../../auth/auth.guard.ts';
import { Controller, Get } from '@nestjs/common';
import { AppService } from '../../services/get-hello.ts';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @SkipJwt()
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}

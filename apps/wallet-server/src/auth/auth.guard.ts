import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { CognitoClient } from '../clients/cognito-client.js';
import { Access } from './access.js';

export type Principal = Awaited<ReturnType<Access['verify']>>;
type AuthRequest = Request & { user: Principal };
const skipJwt = Reflector.createDecorator<boolean>();
export const SkipJwt = () => skipJwt(true);
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<AuthRequest>().user,
);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(Access) private readonly access: Access,
    @Inject(CognitoClient) private readonly cognito: CognitoClient,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    if (this.reflector.get(skipJwt, ctx.getHandler())) return true;
    const request = ctx.switchToHttp().getRequest<AuthRequest>();
    const token = /^Bearer (\S+)$/i.exec(
      request.headers.authorization ?? '',
    )?.[1];
    if (!token) throw new UnauthorizedException();
    const user = await this.access.verify(token);
    await this.cognito.checkSession(token);
    request.user = user;
    return true;
  }
}

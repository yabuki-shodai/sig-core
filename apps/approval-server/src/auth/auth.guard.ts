import { timingSafeEqual } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { Access } from './access.js';

type Service = 'wallet' | 'signer-a' | 'signer-b';
const services = Reflector.createDecorator<Service[]>();
export const Services = (...allowed: Service[]) => services(allowed);
type AuthRequest = Request & { username: string };
export const CurrentUsername = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<AuthRequest>().username,
);

function verifyService(token: string, allowed: Service[]) {
  const credentials: [Service, string | undefined][] = [
    ['wallet', process.env.APPROVAL_WALLET_TOKEN],
    ['signer-a', process.env.APPROVAL_SIGNER_A_TOKEN],
    ['signer-b', process.env.APPROVAL_SIGNER_B_TOKEN],
  ];
  const provided = Buffer.from(token);
  const matches = credentials.filter(([, secret]) => {
    const expected = Buffer.from(secret ?? '');
    return (
      provided.length === expected.length && timingSafeEqual(provided, expected)
    );
  });
  // 同じ資格情報を複数のサービスに設定した場合も識別不能として拒否する。
  if (matches.length !== 1) throw new UnauthorizedException();
  if (!allowed.includes(matches[0][0])) throw new ForbiddenException();
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(Access) private readonly access: Access,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const request = ctx.switchToHttp().getRequest<AuthRequest>();
    const token = /^Bearer (\S+)$/i.exec(
      request.headers.authorization ?? '',
    )?.[1];
    if (!token) throw new UnauthorizedException();
    const allowed = this.reflector.get(services, ctx.getHandler());
    if (allowed) verifyService(token, allowed);
    else request.username = await this.access.username(token);
    return true;
  }
}

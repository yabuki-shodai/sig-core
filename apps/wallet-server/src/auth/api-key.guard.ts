import { apiError } from '../errors/api-error.ts';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly key: Buffer;

  constructor() {
    const key = process.env.WALLET_SERVER_API_KEY;
    if (!key?.trim()) throw new Error('WALLET_SERVER_API_KEY is required');
    this.key = Buffer.from(key);
  }

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const key = Buffer.from(request.get('X-API-Key') ?? '');
    if (key.length !== this.key.length || !timingSafeEqual(key, this.key))
      throw apiError('API_KEY_INVALID');
    return true;
  }
}

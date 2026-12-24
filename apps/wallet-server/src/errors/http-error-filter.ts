import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import { STATUS_CODES } from 'node:http';
import type { Request, Response } from 'express';
import { isErrorCode } from 'types';

@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const known = exception instanceof HttpException;
    const status = known ? exception.getStatus() : 500;
    const body = known ? exception.getResponse() : null;
    const code =
      body &&
      typeof body === 'object' &&
      'code' in body &&
      isErrorCode(status, body.code)
        ? body.code
        : undefined;
    const error = STATUS_CODES[status] ?? 'Request failed';
    // 未知の例外やルーティングエラーに含まれる入力値を外部に出さない。
    const message =
      known && status !== 500 && request.route ? exception.message : error;
    const operation =
      typeof request.route?.path === 'string' ? request.route.path : 'unknown';
    console.error(
      '[wallet-server]',
      request.method,
      operation,
      status,
      code ?? '',
    );
    response.status(status).json({ statusCode: status, error, message, code });
  }
}

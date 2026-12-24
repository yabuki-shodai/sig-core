import { apiError } from '../errors/api-error.ts';
import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import {
  FetchError,
  JwksValidationError,
  JwkValidationError,
} from 'aws-jwt-verify/error';

import { cognito } from '../configs/cognito.ts';

@Injectable()
export class Access {
  private readonly verifier = CognitoJwtVerifier.create({
    userPoolId: cognito.poolId,
    clientId: cognito.clientId,
    tokenUse: 'access',
  });

  async verify(token: string) {
    const claims = await this.verifier.verify(token).catch((error) => {
      if (
        error instanceof FetchError ||
        error instanceof JwksValidationError ||
        error instanceof JwkValidationError
      )
        throw apiError('AUTH_UNAVAILABLE');
      throw new UnauthorizedException();
    });
    if (!Number.isSafeInteger(claims.exp) || claims.exp <= Date.now() / 1000)
      throw new UnauthorizedException();
    const groups = claims['cognito:groups'] ?? [];
    const admin = groups.includes('wallet-admin');
    if (!admin && !groups.includes('wallet-reader'))
      throw new ForbiddenException();
    return {
      sub: claims.sub,
      username: claims.username,
      groups,
      admin,
      exp: claims.exp,
    };
  }
}

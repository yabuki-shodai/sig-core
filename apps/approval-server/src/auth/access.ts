import {
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import {
  FetchError,
  JwksValidationError,
  JwkValidationError,
} from 'aws-jwt-verify/error';

function createVerifier() {
  const { COGNITO_USER_POOL_ID: userPoolId, COGNITO_CLIENT_ID: clientId } =
    process.env;
  if (!userPoolId || !clientId) throw new ServiceUnavailableException();
  return CognitoJwtVerifier.create({
    userPoolId,
    clientId,
    tokenUse: 'access',
  });
}

@Injectable()
export class Access {
  private verifier?: ReturnType<typeof createVerifier>;

  async username(token: string) {
    this.verifier ??= createVerifier();
    const claims = await this.verifier.verify(token).catch((error) => {
      if (
        error instanceof FetchError ||
        error instanceof JwksValidationError ||
        error instanceof JwkValidationError
      )
        throw new ServiceUnavailableException();
      throw new UnauthorizedException();
    });
    if (
      !Number.isSafeInteger(claims.exp) ||
      claims.exp <= Date.now() / 1000 ||
      typeof claims.username !== 'string' ||
      !claims.username.trim()
    )
      throw new UnauthorizedException();
    const groups = claims['cognito:groups'];
    if (!Array.isArray(groups) || !groups.includes('approver'))
      throw new ForbiddenException();
    return claims.username;
  }
}

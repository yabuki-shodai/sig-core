import { apiError } from '../errors/api-error.ts';
import {
  AssociateSoftwareTokenCommand,
  CognitoIdentityProviderClient,
  GetUserCommand,
  GlobalSignOutCommand,
  InitiateAuthCommand,
  RespondToAuthChallengeCommand,
  VerifySoftwareTokenCommand,
  type InitiateAuthCommandOutput,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { cognito } from '../configs/cognito.ts';
import { Access } from '../auth/access.ts';

@Injectable()
export class CognitoClient {
  private readonly clientId = cognito.clientId;
  private readonly secret = cognito.secret;
  private readonly client = new CognitoIdentityProviderClient({
    region: cognito.poolId.split('_')[0],
    maxAttempts: 1,
    requestHandler: { requestTimeout: 9000, throwOnRequestTimeout: true },
  });

  constructor(@Inject(Access) private readonly access: Access) {}

  private identity(username: string) {
    return {
      USERNAME: username,
      SECRET_HASH: createHmac('sha256', this.secret)
        .update(username + this.clientId)
        .digest('base64'),
    };
  }

  // Never forward SDK errors, identifiers or credentials to the browser.
  private async call<T>(request: Promise<T>) {
    try {
      return await request;
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      switch (name) {
        case 'UserNotFoundException':
        case 'UserNotConfirmedException':
        case 'PasswordResetRequiredException':
        case 'NotAuthorizedException':
        case 'ExpiredCodeException':
          throw new UnauthorizedException();
        case 'ForbiddenException':
          throw new ForbiddenException();
        case 'CodeMismatchException':
        case 'EnableSoftwareTokenMFAException':
        case 'InvalidPasswordException':
        case 'PasswordHistoryPolicyViolationException':
        case 'InvalidParameterException':
          throw new BadRequestException();
        case 'TooManyRequestsException':
        case 'LimitExceededException':
          throw new HttpException('Too many attempts', 429);
        default:
          throw apiError('AUTH_UNAVAILABLE');
      }
    }
  }

  private async next(
    username: string,
    response: InitiateAuthCommandOutput,
    completedStep?: string,
  ) {
    if (response.AuthenticationResult) {
      if (
        completedStep !== 'MFA_SETUP' &&
        completedStep !== 'SOFTWARE_TOKEN_MFA'
      )
        throw new ForbiddenException();
      const accessToken = response.AuthenticationResult.AccessToken;
      if (!accessToken) throw new UnauthorizedException();
      const user = await this.access.verify(accessToken);
      return { accessToken, expiresAt: user.exp };
    }
    const { ChallengeName: step, Session: session } = response;
    if (!session) throw new UnauthorizedException();
    const user = response.ChallengeParameters?.USER_ID_FOR_SRP ?? username;
    if (step === 'MFA_SETUP') {
      const setup = await this.call(
        this.client.send(
          new AssociateSoftwareTokenCommand({ Session: session }),
        ),
      );
      if (!setup.SecretCode || !setup.Session)
        throw apiError('AUTH_UNAVAILABLE');
      return { step, user, session: setup.Session, secret: setup.SecretCode };
    }
    if (step === 'NEW_PASSWORD_REQUIRED' || step === 'SOFTWARE_TOKEN_MFA')
      return { step, user, session };
    throw new ForbiddenException();
  }

  async login(user: string, password: string) {
    const response = await this.call(
      this.client.send(
        new InitiateAuthCommand({
          ClientId: this.clientId,
          AuthFlow: 'USER_PASSWORD_AUTH',
          AuthParameters: { ...this.identity(user), PASSWORD: password },
        }),
      ),
    );
    return this.next(user, response);
  }

  async challenge(user: string, session: string, step: string, value: string) {
    const answers: Record<string, string> = this.identity(user);
    if (step === 'NEW_PASSWORD_REQUIRED') answers.NEW_PASSWORD = value;
    else if (step === 'SOFTWARE_TOKEN_MFA')
      answers.SOFTWARE_TOKEN_MFA_CODE = value;
    else if (step === 'MFA_SETUP') {
      const verified = await this.call(
        this.client.send(
          new VerifySoftwareTokenCommand({
            Session: session,
            UserCode: value,
          }),
        ),
      );
      if (verified.Status !== 'SUCCESS' || !verified.Session)
        throw new BadRequestException();
      session = verified.Session;
    } else throw new BadRequestException();
    const response = await this.call(
      this.client.send(
        new RespondToAuthChallengeCommand({
          ClientId: this.clientId,
          ChallengeName: step,
          Session: session,
          ChallengeResponses: answers,
        }),
      ),
    );
    return this.next(user, response, step);
  }

  async checkSession(accessToken: string) {
    // Local JWT verification cannot detect a Cognito sign-out.
    await this.call(
      this.client.send(new GetUserCommand({ AccessToken: accessToken })),
    );
  }

  async logout(accessToken: string) {
    await this.call(
      this.client.send(new GlobalSignOutCommand({ AccessToken: accessToken })),
    );
  }
}

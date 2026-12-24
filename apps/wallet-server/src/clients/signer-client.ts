import { apiError } from '../errors/api-error.ts';
import { defaultProvider } from '@aws-sdk/credential-provider-node';
import { AwsClient } from 'aws4fetch';
import { ConflictException, HttpException, Injectable } from '@nestjs/common';
import type { KeyInfo } from 'types';

@Injectable()
export class SignerClient {
  private readonly credentials = defaultProvider();

  async read(slot: 'A' | 'B'): Promise<KeyInfo> {
    const base = process.env[`SIGNER_${slot}_URL`];
    if (!base) throw apiError('SIGNER_UNAVAILABLE');
    try {
      const url = new URL(base);
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
      ) {
        throw new Error('Invalid signer endpoint');
      }
      url.pathname = url.pathname.replace(/\/$/, '') + '/wallet/key-info';
      const { accessKeyId, secretAccessKey, sessionToken } =
        await this.credentials();
      const client = new AwsClient({
        accessKeyId,
        secretAccessKey,
        sessionToken,
        service: 'execute-api',
        region: process.env.AWS_REGION || 'ap-northeast-1',
        retries: 0,
      });
      const response = await client.fetch(url.href, {
        method: 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
      if (response.status === 404) throw apiError('SIGNER_NOT_INITIALIZED');
      if (response.status === 409)
        throw new ConflictException('Signer key metadata unavailable');
      if (!response.ok) throw new Error('Signer unavailable');
      return (await response.json()) as KeyInfo;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw apiError('SIGNER_UNAVAILABLE');
    }
  }
}

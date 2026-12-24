import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import type { ApprovalRecord, ApprovalTarget } from 'types';

@Injectable()
export class ApprovalClient {
  private async request(path: string, target: ApprovalTarget) {
    const token = process.env.APPROVAL_WALLET_TOKEN;
    try {
      const url = new URL(process.env.APPROVAL_API_ORIGIN ?? '');
      const local = ['localhost', '127.0.0.1'].includes(url.hostname);
      if (
        !token ||
        url.username ||
        url.password ||
        url.href !== url.origin + '/' ||
        (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
      )
        throw new Error();
      return await fetch(url.origin + path, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(target),
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new ServiceUnavailableException();
    }
  }

  async submit(target: ApprovalTarget) {
    const response = await this.request('/internal/approvals', target);
    if (response.status === 409) throw new ConflictException();
    if (!response.ok) throw new ServiceUnavailableException();
    const record: ApprovalRecord = await response.json().catch(() => null);
    if (!record) throw new ServiceUnavailableException();
    const { status, decisions, ...submitted } = record;
    if (
      !['pending', 'approved', 'rejected'].includes(status) ||
      !Array.isArray(decisions)
    )
      throw new ServiceUnavailableException();
    if (!isDeepStrictEqual(target, submitted)) throw new ConflictException();
    return record;
  }
}

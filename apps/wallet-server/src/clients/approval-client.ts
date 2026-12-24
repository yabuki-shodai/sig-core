import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import type { ApprovalRecord, ApprovalTarget } from 'types';

@Injectable()
export class ApprovalClient {
  private async request(path: string, target?: ApprovalTarget) {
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
        method: target ? 'POST' : 'GET',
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
    return this.verify(response, target);
  }

  async get(target: ApprovalTarget) {
    const path = '/internal/approvals/' + encodeURIComponent(target.request_id)
      + '/' + encodeURIComponent(target.plan.id);
    const response = await this.request(path);
    return this.verify(response, target);
  }

  private async verify(response: Response, target: ApprovalTarget) {
    if (response.status === 404 || response.status === 409) throw new ConflictException();
    if (!response.ok) throw new ServiceUnavailableException();
    const record: ApprovalRecord = await response.json().catch(() => null);
    if (!record) throw new ServiceUnavailableException();
    const { status, decisions, ...submitted } = record;
    if (!isDeepStrictEqual(target, submitted)) throw new ConflictException();
    if (!Array.isArray(decisions) || decisions.length > 2) throw new ConflictException();

    const users = new Set<string>();
    let expected: ApprovalRecord['status'] = 'pending';
    for (const entry of decisions) {
      if (
        expected !== 'pending' ||
        typeof entry?.username !== 'string' ||
        !entry.username || entry.username.trim() !== entry.username ||
        entry.username === target.requested_by || users.has(entry.username) ||
        typeof entry.decided_at !== 'string' ||
        !Number.isFinite(Date.parse(entry.decided_at)) ||
        (entry.decision !== 'approve' && entry.decision !== 'reject')
      ) throw new ConflictException();
      users.add(entry.username);
      if (entry.decision === 'reject') expected = 'rejected';
      else if (users.size === 2) expected = 'approved';
    }
    if (status !== expected) throw new ConflictException();
    return record;
  }
}

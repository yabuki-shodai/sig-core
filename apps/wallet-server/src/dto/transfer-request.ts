import type { TransferStatus } from 'types';

export type TransferInput = {
  destination: string;
  amount_sats: number;
  fee_rate_sat_vb: number;
};

export type TransferRequest = TransferInput & {
  id: string;
  wallet_id: string;
  requested_by: string;
  created_at: string;
  status: TransferStatus;
};

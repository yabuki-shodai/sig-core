import type { ApprovalTarget } from "./approval.ts";
import type { KeyInfo } from "./bitcoin.ts";

export type SigningRequest = {
  target: ApprovalTarget;
  signers: { A: KeyInfo; B: KeyInfo };
};

export type SigningResponse = {
  request_id: string;
  plan_id: string;
  signer_id: string;
  signatures: {
    input_index: number;
    /** 圧縮公開鍵の16進表現 */
    public_key: string;
    /** DER署名の末尾に SIGHASH_ALL (01) を付けた16進表現 */
    signature: string;
  }[];
};

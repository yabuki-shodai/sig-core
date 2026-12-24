export type TransferStatus =
  | "pending"
  | "prepared"
  | "awaiting_approval"
  | "approved"
  | "rejected"
  | "signing"
  | "signed"
  | "broadcasting"
  | "broadcast_unknown"
  | "broadcast"
  | "confirmed"
  | "failed";

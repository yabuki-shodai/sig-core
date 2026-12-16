export class WalletError extends Error {
  readonly status: 404 | 409 | 500;

  constructor(status: 404 | 409 | 500, message: string) {
    super(message);
    this.status = status;
  }
}

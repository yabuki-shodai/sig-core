import "server-only";

function required(name: string) {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(`${name} is required`);
  return value;
}

export const config = {
  get bitcoinNetwork(): "testnet" | "mainnet" {
    const network = process.env.BITCOIN_NETWORK ?? "testnet";
    if (network !== "testnet" && network !== "mainnet") {
      throw new Error("BITCOIN_NETWORK must be testnet or mainnet");
    }
    return network;
  },
  get serverUrl() {
    return required("WALLET_SERVER_URL");
  },
  get apiKey() {
    return required("WALLET_SERVER_API_KEY");
  },
};

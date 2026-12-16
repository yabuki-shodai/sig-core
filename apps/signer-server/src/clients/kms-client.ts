import { EncryptCommand, KMSClient } from '@aws-sdk/client-kms';

const client = new KMSClient({});

export async function encryptSeed(
  keyId: string,
  seed: Uint8Array,
): Promise<Uint8Array> {
  const { CiphertextBlob } = await client.send(
    new EncryptCommand({
      KeyId: keyId,
      EncryptionAlgorithm: 'SYMMETRIC_DEFAULT',
      Plaintext: seed,
    }),
  );
  if (!CiphertextBlob?.length) {
    throw new Error('KMS Encrypt returned no ciphertext');
  }
  return CiphertextBlob;
}

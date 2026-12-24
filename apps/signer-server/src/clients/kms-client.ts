import { DecryptCommand, EncryptCommand, KMSClient } from '@aws-sdk/client-kms';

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

export async function decryptSeed(keyId: string, ciphertext: Uint8Array) {
  const { Plaintext } = await client.send(
    new DecryptCommand({
      KeyId: keyId,
      EncryptionAlgorithm: 'SYMMETRIC_DEFAULT',
      CiphertextBlob: ciphertext,
    }),
  );
  return Plaintext;
}

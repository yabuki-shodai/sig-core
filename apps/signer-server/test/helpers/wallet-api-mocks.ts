import {
  type AttributeValue,
  ConditionalCheckFailedException,
  DynamoDBClient,
  GetItemCommand,
  type GetItemCommandOutput,
  PutItemCommand,
  type PutItemCommandOutput,
} from '@aws-sdk/client-dynamodb';
import {
  EncryptCommand,
  type EncryptCommandOutput,
  KMSClient,
} from '@aws-sdk/client-kms';
import { expect, vi } from 'vitest';

const walletTableName = 'wallets-test';
const kmsKeyId = 'test-key';
const encryptedSeed = Uint8Array.of(1, 2, 3);

export function mockWalletAws(initialWallet?: Record<string, AttributeValue>) {
  vi.stubEnv('WALLET_TABLE_NAME', walletTableName);
  vi.stubEnv('WALLET_KMS_KEY_ID', kmsKeyId);
  mockKmsEncryption();
  mockWalletTable(initialWallet);
}

function mockKmsEncryption() {
  const kms: { send(command: EncryptCommand): Promise<EncryptCommandOutput> } =
    KMSClient.prototype;

  vi.spyOn(kms, 'send').mockImplementation((command) => {
    expect(command).toBeInstanceOf(EncryptCommand);
    expect(command.input).toMatchObject({
      KeyId: kmsKeyId,
      EncryptionAlgorithm: 'SYMMETRIC_DEFAULT',
    });
    return Promise.resolve({ $metadata: {}, CiphertextBlob: encryptedSeed });
  });
}

function mockWalletTable(initialWallet?: Record<string, AttributeValue>) {
  const dynamoDB: {
    send(
      command: GetItemCommand | PutItemCommand,
    ): Promise<GetItemCommandOutput | PutItemCommandOutput>;
  } = DynamoDBClient.prototype;
  let storedWallet = initialWallet;

  vi.spyOn(dynamoDB, 'send').mockImplementation((command) => {
    expect(command.input.TableName).toBe(walletTableName);

    if (command instanceof GetItemCommand) {
      expect(command.input.Key).toEqual({ pk: { S: 'WALLET' } });
      return Promise.resolve({ $metadata: {}, Item: storedWallet });
    }

    if (!(command instanceof PutItemCommand)) {
      throw new Error('Unexpected DynamoDB command');
    }

    expect(command.input.Item?.pk).toEqual({ S: 'WALLET' });
    expect(command.input.Item?.encrypted_seed).toEqual({ B: encryptedSeed });
    expect(command.input.ConditionExpression).toBe('attribute_not_exists(#pk)');
    expect(command.input.ExpressionAttributeNames).toEqual({ '#pk': 'pk' });

    if (storedWallet) {
      return Promise.reject(
        new ConditionalCheckFailedException({
          $metadata: {},
          message: 'Wallet already exists',
        }),
      );
    }

    storedWallet = command.input.Item;
    return Promise.resolve({ $metadata: {} });
  });
}

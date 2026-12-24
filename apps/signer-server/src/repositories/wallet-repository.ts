import {
  type AttributeValue,
  ConditionalCheckFailedException,
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
} from '@aws-sdk/client-dynamodb';
import type { WalletResponse } from '../dto/wallet-response.ts';
import { WalletError } from '../errors/wallet-error.ts';
import type { KeyInfo } from 'types';

const walletKey = { pk: { S: 'WALLET' } };

const client = new DynamoDBClient({});

export async function getStoredWallet(
  tableName: string,
): Promise<WalletResponse | undefined> {
  const { Item: item } = await client
    .send(
      new GetItemCommand({
        TableName: tableName,
        Key: walletKey,
        ConsistentRead: true,
        ProjectionExpression: '#id, extended_public_key, created_at',
        ExpressionAttributeNames: { '#id': 'id' },
      }),
    )
    .catch(() => {
      throw new WalletError(500, 'DynamoDB GetItem failed');
    });

  if (!item) {
    return undefined;
  }

  const id = item.id?.S;
  const extendedPublicKey = item.extended_public_key?.S;
  const createdAt = item.created_at?.S;
  if (
    id === undefined ||
    extendedPublicKey === undefined ||
    createdAt === undefined
  ) {
    throw new WalletError(
      500,
      'Stored wallet is missing required string attributes',
    );
  }
  return {
    id,
    extended_public_key: extendedPublicKey,
    created_at: createdAt,
  };
}

export async function insertWallet(
  tableName: string,
  wallet: WalletResponse,
  encryptedSeed: Uint8Array,
  info: Omit<KeyInfo, 'id'>,
): Promise<void> {
  try {
    await client.send(
      new PutItemCommand({
        TableName: tableName,
        Item: {
          ...walletKey,
          id: { S: wallet.id },
          extended_public_key: { S: wallet.extended_public_key },
          encrypted_seed: { B: encryptedSeed },
          network: { S: info.network },
          master_fingerprint: { S: info.master_fingerprint },
          derivation_path: { S: info.derivation_path },
          account_extended_public_key: { S: info.account_extended_public_key },
          created_at: { S: wallet.created_at },
        },
        ConditionExpression: 'attribute_not_exists(#pk)',
        ExpressionAttributeNames: { '#pk': 'pk' },
      }),
    );
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) {
      throw new WalletError(409, 'Wallet already exists');
    }
    throw new WalletError(500, 'DynamoDB PutItem failed');
  }
}

export async function getKeyInfo(tableName: string): Promise<KeyInfo> {
  const { Item: item } = await client
    .send(
      new GetItemCommand({
        TableName: tableName,
        Key: walletKey,
        ConsistentRead: true,
        ProjectionExpression:
          '#id, #network, master_fingerprint, derivation_path, account_extended_public_key',
        ExpressionAttributeNames: { '#id': 'id', '#network': 'network' },
      }),
    )
    .catch(() => {
      throw new WalletError(500, 'DynamoDB GetItem failed');
    });
  if (!item) throw new WalletError(404, 'Wallet not found');
  return readKeyInfo(item);
}

export async function getSigningWallet(tableName: string) {
  const { Item } = await client.send(
    new GetItemCommand({
      TableName: tableName,
      Key: walletKey,
      ConsistentRead: true,
      ProjectionExpression:
        '#id, #network, master_fingerprint, derivation_path, account_extended_public_key, extended_public_key, encrypted_seed',
      ExpressionAttributeNames: { '#id': 'id', '#network': 'network' },
    }),
  );
  if (!Item) throw new WalletError(404, 'Wallet not found');
  const encryptedSeed = Item.encrypted_seed?.B;
  const extendedPublicKey = Item.extended_public_key?.S;
  if (!encryptedSeed?.length || !extendedPublicKey)
    throw new WalletError(409, 'Signing wallet unavailable');
  return { info: readKeyInfo(Item), encryptedSeed, extendedPublicKey };
}

function readKeyInfo(item: Record<string, AttributeValue>): KeyInfo {
  const id = item.id?.S;
  const network = item.network?.S;
  const master_fingerprint = item.master_fingerprint?.S;
  const derivation_path = item.derivation_path?.S;
  const account_extended_public_key = item.account_extended_public_key?.S;
  if (
    !id ||
    (network !== 'mainnet' && network !== 'testnet') ||
    !master_fingerprint ||
    !derivation_path ||
    !account_extended_public_key
  ) {
    throw new WalletError(409, 'Wallet key metadata unavailable');
  }
  return {
    id,
    network,
    master_fingerprint,
    derivation_path,
    account_extended_public_key,
  };
}

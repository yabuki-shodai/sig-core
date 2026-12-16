import {
  ConditionalCheckFailedException,
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
} from '@aws-sdk/client-dynamodb';
import type { WalletResponse } from '../dto/wallet-response.ts';
import { WalletError } from '../errors/wallet-error.ts';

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

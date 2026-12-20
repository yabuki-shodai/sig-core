import { CognitoIdentityProvider } from '@aws-sdk/client-cognito-identity-provider';
import { password } from '@inquirer/prompts';

async function main() {
  const poolId = process.env.COGNITO_USER_POOL_ID?.trim();
  const username = process.env.COGNITO_USERNAME?.trim();
  const group = process.env.COGNITO_GROUP?.trim();
  if (!poolId) throw new Error('COGNITO_USER_POOL_ID is required');
  if (!username) throw new Error('COGNITO_USERNAME is required');
  if (group !== 'wallet-reader' && group !== 'wallet-admin')
    throw new Error('COGNITO_GROUP must be wallet-reader or wallet-admin');

  const cognito = new CognitoIdentityProvider({ region: poolId.split('_')[0] });
  const user = { UserPoolId: poolId, Username: username };

  console.log(`${poolId} / ${username} / ${group}`);
  const temporary = await password({ message: '仮パスワード' });

  await cognito.adminCreateUser({
    ...user,
    TemporaryPassword: temporary,
    MessageAction: 'SUPPRESS',
  });
  await cognito.adminAddUserToGroup({ ...user, GroupName: group }).catch(() => {
    throw new Error(
      `ユーザーは作成済みです。Cognito で ${username} を ${group} に追加してください。`,
    );
  });
  console.log('ユーザー作成とグループへの追加が完了しました。');
}

await main();

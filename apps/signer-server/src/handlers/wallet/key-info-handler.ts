import { getKeyInfo } from '../../repositories/wallet-repository.ts';
import { errorResponse } from '../../responses/error-response.ts';
import { jsonResponse } from '../../responses/json-response.ts';
import { walletSetting } from '../../services/wallet-setting.ts';

export async function handler() {
  try {
    return jsonResponse(
      200,
      await getKeyInfo(walletSetting('WALLET_TABLE_NAME')),
    );
  } catch (error) {
    return errorResponse(error);
  }
}

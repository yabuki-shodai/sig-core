import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    env: {
      WALLET_SERVER_API_KEY: 'test-api-key',
      COGNITO_USER_POOL_ID: 'ap-northeast-1_Test',
      COGNITO_CLIENT_ID: 'client',
      COGNITO_CLIENT_SECRET: 'test',
    },
    root: './',
    include: ['**/*.e2e-spec.ts'],
  },
});

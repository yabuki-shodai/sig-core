function required(key: string) {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is required`);
  return value;
}

export const cognito = {
  get poolId() {
    return required('COGNITO_USER_POOL_ID');
  },
  get clientId() {
    return required('COGNITO_CLIENT_ID');
  },
  get secret() {
    return required('COGNITO_CLIENT_SECRET');
  },
};

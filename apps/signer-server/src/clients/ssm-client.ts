import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';

const client = new SSMClient({});

export async function approvalToken() {
  const arn = process.env.APPROVAL_TOKEN_PARAMETER_ARN;
  if (!arn || !/^arn:aws:ssm:[a-z0-9-]+:\d{12}:parameter\/[\w./-]+$/.test(arn))
    throw new Error('Invalid approval parameter');
  const { Parameter } = await client.send(
    new GetParameterCommand({ Name: arn, WithDecryption: true }),
  );
  if (
    Parameter?.ARN !== arn ||
    Parameter.Type !== 'SecureString' ||
    !Parameter.Value ||
    /\s/.test(Parameter.Value)
  )
    throw new Error('Invalid approval credential');
  return Parameter.Value;
}

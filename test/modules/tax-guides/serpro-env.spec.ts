import * as Joi from 'joi';
import { SERPRO_ENV_SCHEMA } from '@modules/tax-guides/constants/serpro-env.schema';

const validate = (env: Record<string, string>) =>
  Joi.object({ NODE_ENV: Joi.string(), ...SERPRO_ENV_SCHEMA }).validate(env);
const credentials = {
  SERPRO_CONSUMER_KEY: 'k',
  SERPRO_CONSUMER_SECRET: 's',
  SERPRO_CERT_PFX_BASE64: 'cGZ4',
  SERPRO_CERT_PASSPHRASE: 'p',
  SERPRO_CONTRACTOR_CNPJ: '11222333000181',
};

describe('SERPRO_ENV_SCHEMA', () => {
  it('is disabled and needs nothing by default', () => {
    const { error, value } = validate({ NODE_ENV: 'production' });
    expect(error).toBeUndefined();
    expect(value).toMatchObject({ SERPRO_MODE: 'disabled', TAX_GUIDE_DAILY_LIMIT: 20 });
  });

  it('allows the sandbox only outside production', () => {
    expect(validate({ NODE_ENV: 'development', SERPRO_MODE: 'sandbox' }).error).toBeUndefined();
    expect(validate({ NODE_ENV: 'production', SERPRO_MODE: 'sandbox' }).error).toBeDefined();
  });

  it('requires every credential in production mode', () => {
    expect(validate({ SERPRO_MODE: 'production', ...credentials }).error).toBeUndefined();
    for (const key of Object.keys(credentials)) {
      expect(
        validate({ SERPRO_MODE: 'production', ...credentials, [key]: undefined }).error,
      ).toBeDefined();
    }
  });
});

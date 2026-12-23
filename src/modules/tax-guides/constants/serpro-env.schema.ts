import * as Joi from 'joi';
import { SERPRO_MODES } from '@modules/tax-guides/constants/serpro.constants';
import { DEFAULT_DAILY_LIMIT } from '@modules/tax-guides/constants/tax-guides.constants';

const credential = (schema: Joi.StringSchema = Joi.string()) =>
  schema.when('SERPRO_MODE', { is: SERPRO_MODES.PRODUCTION, then: Joi.required() });

export const SERPRO_ENV_SCHEMA = {
  // The sandbox issues fake guides, so it must never reach real clients.
  SERPRO_MODE: Joi.string()
    .default(SERPRO_MODES.DISABLED)
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.valid(SERPRO_MODES.DISABLED, SERPRO_MODES.PRODUCTION),
      otherwise: Joi.valid(...Object.values(SERPRO_MODES)),
    }),
  SERPRO_CONSUMER_KEY: credential(),
  SERPRO_CONSUMER_SECRET: credential(),
  SERPRO_CERT_PFX_BASE64: credential(Joi.string().base64()),
  SERPRO_CERT_PASSPHRASE: credential(),
  SERPRO_CONTRACTOR_CNPJ: credential(Joi.string().pattern(/^[0-9A-Z]{12}\d{2}$/)),
  TAX_GUIDE_DAILY_LIMIT: Joi.number().integer().positive().default(DEFAULT_DAILY_LIMIT),
};

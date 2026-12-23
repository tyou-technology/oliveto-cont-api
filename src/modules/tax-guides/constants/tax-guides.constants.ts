import * as Joi from 'joi';

export const TAX_GUIDES_ROUTE = 'tax-guides';

export const GUIDE_TYPES = ['DAS_MEI', 'DAS_SIMPLES', 'DCTFWEB', 'DARF'] as const;

export const INVALID_CNPJ = 'cnpj must be a valid CNPJ';
export const SERPRO_NOT_CONFIGURED = 'Tax guide provider is not configured';

export const PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Shown to the user as is, hence in Portuguese. */
export const GUIDE_ERROR_MESSAGES = {
  AUTHORIZATION_MISSING: 'A empresa não tem procuração no e-CAC para este serviço.',
  PROVIDER_ERROR: 'Não foi possível gerar a guia agora. Tente novamente mais tarde.',
  PROVIDER_TIMEOUT: 'A Receita demorou para responder. Tente novamente em alguns minutos.',
} as const;

export const SERPRO_HTTP = {
  AUTH_URL: 'https://autenticacao.sapi.serpro.gov.br/authenticate',
  EMIT_URL: 'https://gateway.apiserpro.serpro.gov.br/integra-contador/v1/Emitir',
  ROLE_TYPE: 'TERCEIROS',
  AUTH_BODY: 'grant_type=client_credentials',
  AUTH_TIMEOUT_MS: 15_000,
  // Serpro's own gateway gives up at 30 s.
  EMIT_TIMEOUT_MS: 32_000,
  TOKEN_MARGIN_MS: 60_000,
} as const;

/** Identifier type for a CNPJ in the request envelope. */
export const SERPRO_CNPJ_TYPE = 2;

/** Message codes, without brackets. DCTFWeb sometimes leaves the prefix out ("MG08"). */
export const SERPRO_CODES = {
  SUCCESS: /^Sucesso|MG00$|MG11$/,
  NOTICE: /^Aviso-/,
  REFUSAL: /^(Aviso|EntradaIncorreta)-|^(MG04|MG07|MG08|MG09|MG10|MSGIC01|APIGUIA\d+)$/,
  AUTHORIZATION_MISSING: /ICGERENCIADOR-(022|032)$/,
} as const;

export const SERPRO_MODES = {
  DISABLED: 'disabled',
  SANDBOX: 'sandbox',
  PRODUCTION: 'production',
} as const;

const credential = (schema: Joi.StringSchema = Joi.string()) =>
  schema.when('SERPRO_MODE', { is: SERPRO_MODES.PRODUCTION, then: Joi.required() });

export const SERPRO_ENV_SCHEMA = {
  // The sandbox returns fake guides, so it must never reach real users.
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
};

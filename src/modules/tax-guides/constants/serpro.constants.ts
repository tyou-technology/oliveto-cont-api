import { GuideNotice } from '@modules/tax-guides/types/issued-document.type';
import { TaxGuideErrorCode } from '@modules/tax-guides/constants/tax-guide-errors.constants';

export const SERPRO_MODES = {
  DISABLED: 'disabled',
  SANDBOX: 'sandbox',
  PRODUCTION: 'production',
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

/**
 * Serpro message codes, matched by their ending because the prefix varies
 * ("[Aviso-PGMEI-MSG_23018]", "MG08", "Aviso-DCTFWEB-MG08"). The first rule wins.
 */
export const SERPRO_REFUSALS: readonly [TaxGuideErrorCode, readonly string[]][] = [
  ['AUTHORIZATION_MISSING', ['ICGERENCIADOR-022', 'ICGERENCIADOR-032']],
  ['ALREADY_PAID', ['PGMEI-MSG_23018']],
  ['ACTIVE_DEBT', ['PGMEI-MSG_13011']],
  ['IN_INSTALLMENT_PLAN', ['PGMEI-MSG_A0001']],
  ['ANNUAL_DECLARATION_PENDING', ['PGMEI-MSG_23015']],
  ['NOT_ELIGIBLE', ['PGMEI-MSG_23008', 'PGMEI-MSG_23013']],
  ['GUIDE_IN_PROGRESS', ['PGMEI-MSG_23099']],
  ['PAYMENT_DATE_REJECTED', ['PGMEI-MSG_23004', 'MSG_ISN_004', 'APIGUIA02']],
  [
    'DECLARATION_NOT_FOUND',
    ['MSG_ISN_005', 'MSG_ISN_027', 'MSG_ISN_069', 'MG08', 'MG10', 'APIGUIA01'],
  ],
  ['NOTHING_TO_PAY', ['PGMEI-MSG_23017', 'PGMEI-MSG_23019', 'MSG_ISN_066', 'MSG_ISN_070']],
];

/** Any other refusal caused by the request itself, not by a failure at Serpro. */
export const SERPRO_GENERIC_REFUSAL = /^(EntradaIncorreta|Aviso)-|^(MG04|MG07|MSGIC01|APIGUIA\d+)$/;

/** Sicalc uses one code for every refusal, so a date refusal is only known by its text. */
export const SICALC_REFUSAL_CODE = 'EntradaIncorreta-SICALC';
export const SICALC_DATE_REFUSAL = /data de consolida|darf fora de validade/i;

export const SERPRO_NOTICES: readonly [GuideNotice, string][] = [
  ['PARTIAL_ACTIVE_DEBT', 'PGMEI-MSG_13012'],
  ['AUTOMATIC_DEBIT', 'PGMEI-MSG_A0002'],
  ['INSTALLMENT_PLAN', 'PGMEI-MSG_A0001'],
  ['ACCUMULATED_AMOUNTS', 'PGMEI-MSG_A0009'],
];

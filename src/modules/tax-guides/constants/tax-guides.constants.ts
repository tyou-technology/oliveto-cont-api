import { DarfPeriodType } from '@prisma/client';

export const TAX_GUIDES_ROUTES = {
  BASE: 'companies/:companyId/tax-guides',
  BY_ID: ':guideId',
  PDF: ':guideId/pdf',
} as const;

export const DARFS_ROUTES = {
  BASE: 'companies/:companyId/darfs',
  BY_ID: ':darfId',
} as const;

export const TAX_GUIDE_ACTIONS = {
  ISSUE: 'issue',
  LIST: 'list',
  VIEW: 'view',
  DOWNLOAD: 'download',
  CREATE_DARF: 'create_darf',
  LIST_DARFS: 'list_darfs',
  ARCHIVE_DARF: 'archive_darf',
} as const;

const MINUTE_MS = 60_000;

/** An identical guide issued within this window is returned instead of billing a new call. */
export const REUSE_WINDOW_MS = 60 * MINUTE_MS;

/**
 * A guide still PENDING after this was interrupted (e.g. a deploy). Must stay above
 * the slowest possible issue: two authentications plus two calls (see SERPRO_HTTP).
 */
export const PENDING_EXPIRES_MS = 3 * MINUTE_MS;

export const DEFAULT_DAILY_LIMIT = 20;

export const THIRTEENTH_SALARY = '13';

/** YYYY-MM, or YYYY-13 for the 13th salary. */
export const PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-3])$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const MONTH_YEAR = '(0[1-9]|1[0-2])/\\d{4}';

/** Sicalc `tipoPA` codes and the `dataPA` format each one takes. */
export const DARF_PERIODS: Record<DarfPeriodType, { code: string; pattern: RegExp }> = {
  ANNUAL: { code: 'AN', pattern: /^\d{4}$/ },
  QUARTERLY: { code: 'TR', pattern: /^0[1-4]\/\d{4}$/ },
  MONTHLY: { code: 'ME', pattern: new RegExp(`^${MONTH_YEAR}$`) },
  FORTNIGHTLY: { code: 'QZ', pattern: new RegExp(`^0[12]/${MONTH_YEAR}$`) },
  TEN_DAY: { code: 'DC', pattern: new RegExp(`^0[1-3]/${MONTH_YEAR}$`) },
  WEEKLY: { code: 'SM', pattern: new RegExp(`^0[1-5]/${MONTH_YEAR}$`) },
  DAILY: { code: 'DI', pattern: new RegExp(`^(0[1-9]|[12]\\d|3[01])/${MONTH_YEAR}$`) },
};

export const DARF_LIMITS = {
  descriptionMin: 2,
  descriptionMax: 120,
  referenceMax: 20,
  quotaMax: 99,
  amountMin: 0.01,
  amountMax: 999_999_999.99,
} as const;

export const DARF_MESSAGES = {
  NOT_FOUND: 'DARF not found',
  PERIOD_FORMAT: 'period does not match the format of periodType',
  DUE_DATE_OR_QUOTA: 'send exactly one of dueDate and quota',
} as const;

export const TAX_GUIDE_NOT_FOUND = 'Tax guide not found';

export const PDF_RESPONSE = {
  CONTENT_TYPE: 'application/pdf',
  CACHE_CONTROL: 'private, no-store',
} as const;

/** Resolves to null when SERPRO_MODE is "disabled". */
export const SERPRO_GATEWAY = Symbol('SERPRO_GATEWAY');

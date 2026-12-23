import { HttpStatus } from '@nestjs/common';

/** Public contract: the frontend decides on these codes (docs/specs/tax-guides.md, section 4). */
export const TAX_GUIDE_ERRORS = {
  INVALID_PERIOD: [HttpStatus.BAD_REQUEST, 'Period is missing, in the future or not allowed'],
  INVALID_PAYMENT_DATE: [HttpStatus.BAD_REQUEST, 'Payment date is missing or not allowed'],
  INVALID_DARF_REFERENCE: [HttpStatus.BAD_REQUEST, 'darfId is required for DARF only'],
  GUIDE_IN_PROGRESS: [HttpStatus.CONFLICT, 'Another guide is being issued for this company'],
  GUIDE_NOT_ENABLED: [HttpStatus.UNPROCESSABLE_ENTITY, 'Guide type not enabled for this company'],
  DECLARATION_NOT_FOUND: [HttpStatus.UNPROCESSABLE_ENTITY, 'No active declaration for the period'],
  ANNUAL_DECLARATION_PENDING: [HttpStatus.UNPROCESSABLE_ENTITY, 'Yearly declaration is pending'],
  ALREADY_PAID: [HttpStatus.UNPROCESSABLE_ENTITY, 'The period is already paid'],
  NOTHING_TO_PAY: [HttpStatus.UNPROCESSABLE_ENTITY, 'Nothing to pay, or below the minimum amount'],
  ACTIVE_DEBT: [HttpStatus.UNPROCESSABLE_ENTITY, 'The debt was sent to active debt collection'],
  IN_INSTALLMENT_PLAN: [HttpStatus.UNPROCESSABLE_ENTITY, 'The period is in an instalment plan'],
  NOT_ELIGIBLE: [HttpStatus.UNPROCESSABLE_ENTITY, 'Company not eligible in the period'],
  PAYMENT_DATE_REJECTED: [HttpStatus.UNPROCESSABLE_ENTITY, 'Payment date refused by the provider'],
  AUTHORIZATION_MISSING: [HttpStatus.UNPROCESSABLE_ENTITY, 'Company has not granted e-CAC access'],
  GUIDE_REJECTED: [HttpStatus.UNPROCESSABLE_ENTITY, 'The provider refused to issue the guide'],
  DAILY_LIMIT_REACHED: [HttpStatus.TOO_MANY_REQUESTS, 'Daily guide limit reached'],
  GUIDE_PROVIDER_ERROR: [HttpStatus.BAD_GATEWAY, 'The guide provider failed'],
  GUIDE_PROVIDER_UNAVAILABLE: [HttpStatus.SERVICE_UNAVAILABLE, 'Guide provider unavailable'],
  GUIDE_PROVIDER_TIMEOUT: [HttpStatus.GATEWAY_TIMEOUT, 'The guide provider did not answer in time'],
} as const satisfies Record<string, readonly [HttpStatus, string]>;

export type TaxGuideErrorCode = keyof typeof TAX_GUIDE_ERRORS;

/** Stored on failures that are not a TaxGuideException. */
export const FAILURE_INTERRUPTED = 'INTERRUPTED';
export const FAILURE_INTERNAL = 'INTERNAL';

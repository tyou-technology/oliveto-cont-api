export const CALCULATION_QUEUE = 'calculation';

export const CALCULATOR_ROUTES = {
  BASE: 'v1/calculadora',
  LEAD: 'lead',
  CONTACT: 'lead/:id/contato',
  UPLOAD: 'upload',
  RESULT: 'resultado/:jobId',
} as const;

export const CALCULATOR_ACTIONS = {
  CREATE_LEAD: 'create_lead',
  UPLOAD: 'upload',
  VIEW_RESULT: 'view_result',
  CONTACT: 'contact',
} as const;

export const UPLOAD_FILE_FIELD = 'cnis';

export const BYTES_PER_MB = 1024 * 1024;

export const UPLOAD_LIMITS = {
  defaultMaxMb: 15,
  // MIME do cliente é apenas dica (clients enviam octet-stream para PDFs sem
  // extensão reconhecida). A garantia real de que é PDF é a assinatura %PDF.
  acceptedMimes: ['application/pdf', 'application/octet-stream'] as string[],
  signature: '%PDF',
} as const;

export const CALCULATOR_ERROR_MESSAGES = {
  COMPETENCIA_SEM_TETO: 'No ceiling (teto) configured for the given competência',
  INVALID_FILE: 'Invalid file: only PDF up to the configured size is accepted',
  JOB_NOT_FOUND: 'Calculation job not found',
} as const;

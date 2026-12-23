export const COMPANIES_ROUTES = {
  BASE: 'companies',
  MINE: 'mine',
  BY_ID: ':companyId',
  MEMBER: ':companyId/members/:userId',
} as const;

export const COMPANY_ACTIONS = {
  CREATE: 'create',
  UPDATE: 'update',
  VIEW: 'view',
  LIST: 'list',
  LIST_MINE: 'list_mine',
  LINK_MEMBER: 'link_member',
  UNLINK_MEMBER: 'unlink_member',
} as const;

export const COMPANY_ERROR_CODES = {
  CNPJ_ALREADY_REGISTERED: 'CNPJ_ALREADY_REGISTERED',
} as const;

export const COMPANY_ERROR_MESSAGES = {
  COMPANY_NOT_FOUND: 'Company not found',
  COMPANY_OR_USER_NOT_FOUND: 'Company or user not found',
  CNPJ_ALREADY_REGISTERED: 'A company with this CNPJ already exists',
  INVALID_CNPJ: 'cnpj must be a valid CNPJ',
} as const;

export const COMPANY_FIELD_LIMITS = { nameMin: 2, nameMax: 150 } as const;

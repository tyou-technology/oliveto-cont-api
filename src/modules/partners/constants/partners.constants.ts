import { IMAGE_KEY_PATTERN, IMAGE_UPLOAD } from '@common/uploads/image-upload.constants';

export const PARTNERS_ROUTES = {
  BASE: 'partners',
  ACTIVE: 'active',
  BY_ID: ':id',
} as const;

export const PARTNER_ACTIONS = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  VIEW: 'view',
  LIST: 'list',
  LIST_ACTIVE: 'list_active',
} as const;

export const PARTNER_ERROR_MESSAGES = {
  PARTNER_NOT_FOUND: 'Partner not found',
  LOGO_REQUIRED: 'Partner logo is required',
  INVALID_LOGO: 'Logo must be a PNG, JPEG or WebP image within the size limit',
} as const;

export const PARTNER_FIELD_LIMITS = {
  nameMin: 2,
  nameMax: 120,
  linkUrlMax: 2048,
} as const;

export const PARTNER_LINK_PROTOCOLS = ['http', 'https'];

export { BYTES_PER_MB } from '@common/uploads/image-upload.constants';

export const PARTNER_LOGO = {
  field: 'logo',
  defaultMaxMb: 2,
  hardCeilingMb: IMAGE_UPLOAD.hardCeilingMb,
  minDimensionPx: 16,
  maxInputPixels: IMAGE_UPLOAD.maxInputPixels,
  outputMaxWidth: 480,
  outputMaxHeight: 240,
  outputQuality: 85,
  defaultStorageDir: './uploads/partners',
  // Served as static files under the global /api prefix.
  serveRoot: '/api/uploads/partners',
  publicPathSuffix: '/uploads/partners',
} as const;

export const PARTNER_LOGO_KEY_PATTERN = IMAGE_KEY_PATTERN;

export const PARTNER_LOGO_STORAGE = Symbol('PARTNER_LOGO_STORAGE');

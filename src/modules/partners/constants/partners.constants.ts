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

export const BYTES_PER_MB = 1024 * 1024;

export const PARTNER_LOGO = {
  field: 'logo',
  defaultMaxMb: 2,
  // Multer hard ceiling: aborts the stream before buffering absurd payloads.
  // The precise business limit (PARTNER_LOGO_MAX_MB) is enforced by the validator.
  hardCeilingMb: 5,
  // SVG is deliberately excluded: it can carry script and would be served
  // from our own origin.
  acceptedFormats: ['png', 'jpeg', 'webp'] as readonly string[],
  minDimensionPx: 16,
  // Decompression-bomb guard for sharp (width * height).
  maxInputPixels: 40_000_000,
  outputMaxWidth: 480,
  outputMaxHeight: 240,
  outputQuality: 85,
  outputExtension: 'webp',
  defaultStorageDir: './uploads/partners',
  // Served by ServeStaticModule under the global /api prefix.
  serveRoot: '/api/uploads/partners',
  defaultPublicApiUrl: 'http://localhost:8080/api',
  publicPathSuffix: '/uploads/partners',
  cacheMaxAge: '1y',
} as const;

// Matches keys produced by LocalPartnerLogoStorage ("<uuid>.webp"); anything
// else is rejected before touching the filesystem (path traversal guard).
export const PARTNER_LOGO_KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;

export const PARTNER_LOGO_STORAGE = Symbol('PARTNER_LOGO_STORAGE');

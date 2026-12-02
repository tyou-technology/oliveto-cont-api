export const BCRYPT_SALT_ROUNDS = 12;

export const USER_FIELD_LIMITS = {
  nameMax: 120,
  passwordMin: 8,
} as const;

export const USER_AVATAR = {
  field: 'avatar',
  defaultMaxMb: 2,
  minDimensionPx: 16,
  // Center-cropped square.
  outputSizePx: 256,
  outputQuality: 85,
  defaultStorageDir: './uploads/avatars',
  // Served as static files under the global /api prefix.
  serveRoot: '/api/uploads/avatars',
  publicPathSuffix: '/uploads/avatars',
} as const;

export const USER_AVATAR_STORAGE = Symbol('USER_AVATAR_STORAGE');

export const USERS_ROUTES = {
  BASE: 'users',
  ME: 'me',
  BY_ID: ':id',
  ROLE: ':id/role',
  PASSWORD: ':id/password',
} as const;

export const USER_ACTIONS = {
  PROFILE_VIEW: 'profile_view',
  PROFILE_UPDATE: 'profile_update',
  LIST: 'list',
  CREATE: 'create',
  ADMIN_UPDATE: 'admin_update',
  ROLE_CHANGE: 'role_change',
  PASSWORD_CHANGE: 'password_change',
} as const;

export const USER_ERROR_MESSAGES = {
  USER_NOT_FOUND: 'User not found',
  EMAIL_ALREADY_EXISTS: 'Email already exists',
  ADMIN_CANNOT_CHANGE_OWN_ROLE: 'Admins cannot change their own role',
  CANNOT_MANAGE_HIGHER_ROLE: 'You cannot manage a user with a higher role than yours',
  CANNOT_ASSIGN_HIGHER_ROLE: 'You cannot assign a role higher than yours',
  CANNOT_CHANGE_PASSWORD: 'You cannot change the password of this user',
  INVALID_AVATAR: 'Avatar must be a PNG, JPEG or WebP image within the size limit',
} as const;

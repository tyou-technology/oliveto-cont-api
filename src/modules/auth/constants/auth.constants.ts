export const BCRYPT_SALT_ROUNDS = 12;

export const REFRESH_TOKEN_COOKIE = 'refresh_token';

export const AUTH_ROUTES = {
  BASE: 'auth',
  REGISTER: 'register',
  LOGIN: 'login',
  REFRESH: 'refresh',
  LOGOUT: 'logout',
} as const;

export const AUTH_ACTIONS = {
  REGISTER: 'register',
  LOGIN: 'login',
  REFRESH: 'refresh',
  LOGOUT: 'logout',
} as const;

export const AUTH_ERROR_MESSAGES = {
  INVALID_CREDENTIALS: 'Invalid credentials',
  INVALID_REFRESH_TOKEN: 'Invalid refresh token',
  MISSING_REFRESH_TOKEN: 'Refresh token cookie is missing',
} as const;

export const JWT_ALGORITHM = 'HS256';

export const REFRESH_TOKEN_BLACKLIST = {
  KEY_PREFIX: 'auth:refresh:blacklist:',
  // Valor armazenado é irrelevante; só a existência da chave importa.
  REVOKED_FLAG: '1',
} as const;

export const REDIS_CLIENT = 'AUTH_REDIS_CLIENT';

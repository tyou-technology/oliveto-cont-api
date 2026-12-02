export const REVALIDATION_TAGS = {
  PARTNERS: 'partners',
  ARTICLES: 'articles',
} as const;

export const REVALIDATION_HTTP = {
  // Trailing slash: the front runs with trailingSlash: true and would 308-redirect otherwise.
  path: '/api/revalidate/',
  secretHeader: 'x-revalidate-secret',
  timeoutMs: 3000,
} as const;

export const BYTES_PER_MB = 1024 * 1024;

/**
 * Rules shared by every image upload (partner logos, user avatars). SVG is
 * deliberately excluded: it can carry script and would be served from our
 * own origin.
 */
export const IMAGE_UPLOAD = {
  acceptedFormats: ['png', 'jpeg', 'webp'] as readonly string[],
  // Decompression-bomb guard for sharp (width * height).
  maxInputPixels: 40_000_000,
  // Multer hard ceiling: aborts the stream before buffering absurd payloads.
  // The precise per-feature limit is enforced by each validator.
  hardCeilingMb: 5,
  outputExtension: 'webp',
  defaultPublicApiUrl: 'http://localhost:8080/api',
  cacheMaxAge: '1y',
} as const;

// Matches keys produced by LocalImageStorage ("<uuid>.webp"); anything else is
// rejected before touching the filesystem (path traversal guard).
export const IMAGE_KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;

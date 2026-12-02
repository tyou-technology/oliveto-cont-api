import { ConfigService } from '@nestjs/config';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import * as sharp from 'sharp';
import { PARTNER_LOGO_KEY_PATTERN } from '@modules/partners/constants/partners.constants';
import { InvalidPartnerLogoException } from '@modules/partners/exception/invalid-partner-logo.exception';
import { PartnerLogoProcessor } from '@modules/partners/processor/partner-logo.processor';
import { LocalPartnerLogoStorage } from '@modules/partners/storage/local-partner-logo-storage.service';
import { PartnerLogoValidator } from '@modules/partners/validation/partner-logo.validator';

// ── Helpers ───────────────────────────────────────────────────────────────────

const configWith = (values: Record<string, unknown>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

const image = (format: 'png' | 'jpeg' | 'webp' | 'gif', width = 800, height = 400) =>
  sharp({ create: { width, height, channels: 3, background: { r: 200, g: 30, b: 30 } } })
    .toFormat(format)
    .toBuffer();

const asUpload = (buffer: Buffer, mimetype = 'image/png') =>
  ({ buffer, size: buffer.length, mimetype }) as Express.Multer.File;

const SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><script>alert(1)</script><rect width="100" height="50"/></svg>',
);

// ── PartnerLogoValidator ──────────────────────────────────────────────────────

describe('PartnerLogoValidator', () => {
  const validator = new PartnerLogoValidator(configWith({ PARTNER_LOGO_MAX_MB: 2 }));

  it.each(['png', 'jpeg', 'webp'] as const)('accepts a real %s image', async (format) => {
    await expect(validator.validate(asUpload(await image(format)))).resolves.toBeUndefined();
  });

  it('rejects SVG even when the client claims it is a PNG', async () => {
    await expect(validator.validate(asUpload(SVG, 'image/png'))).rejects.toThrow(
      InvalidPartnerLogoException,
    );
  });

  it('rejects formats outside the allowlist (GIF)', async () => {
    await expect(validator.validate(asUpload(await image('gif')))).rejects.toThrow(
      InvalidPartnerLogoException,
    );
  });

  it('rejects bytes that are not an image', async () => {
    await expect(
      validator.validate(asUpload(Buffer.from('%PDF-1.7 not an image'))),
    ).rejects.toThrow(InvalidPartnerLogoException);
  });

  it('rejects images smaller than the minimum dimension', async () => {
    await expect(validator.validate(asUpload(await image('png', 8, 8)))).rejects.toThrow(
      InvalidPartnerLogoException,
    );
  });

  it('rejects files above the configured size limit', async () => {
    const strict = new PartnerLogoValidator(configWith({ PARTNER_LOGO_MAX_MB: 0.0001 }));
    await expect(strict.validate(asUpload(await image('png')))).rejects.toThrow(
      InvalidPartnerLogoException,
    );
  });

  it('rejects an empty upload', async () => {
    await expect(validator.validate(asUpload(Buffer.alloc(0)))).rejects.toThrow(
      InvalidPartnerLogoException,
    );
  });
});

// ── PartnerLogoProcessor ──────────────────────────────────────────────────────

describe('PartnerLogoProcessor', () => {
  const processor = new PartnerLogoProcessor();

  it('converts to WebP and fits inside 480x240 keeping the aspect ratio', async () => {
    const output = await processor.normalize(await image('png', 2000, 500));
    const meta = await sharp(output).metadata();

    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(480);
    expect(meta.height).toBe(120);
  });

  it('never upscales small logos', async () => {
    const meta = await sharp(await processor.normalize(await image('jpeg', 100, 50))).metadata();
    expect(meta.width).toBe(100);
    expect(meta.height).toBe(50);
  });

  it('strips EXIF metadata', async () => {
    const withExif = await sharp(await image('jpeg'))
      .withMetadata({ exif: { IFD0: { Copyright: 'secret-author' } } })
      .toBuffer();

    const meta = await sharp(await processor.normalize(withExif)).metadata();
    expect(meta.exif).toBeUndefined();
  });
});

// ── LocalPartnerLogoStorage ───────────────────────────────────────────────────

describe('LocalPartnerLogoStorage', () => {
  let dir: string;
  let storage: LocalPartnerLogoStorage;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'partner-logos-'));
    storage = new LocalPartnerLogoStorage(
      configWith({
        PARTNER_LOGO_STORAGE_DIR: dir,
        PUBLIC_API_URL: 'https://api.example.com/api/',
      }),
    );
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('saves under a random UUID key and reads back the same bytes', async () => {
    const key = await storage.save(Buffer.from('webp-bytes'));

    expect(key).toMatch(PARTNER_LOGO_KEY_PATTERN);
    expect(readFileSync(join(dir, key)).toString()).toBe('webp-bytes');
  });

  it('builds the public URL without double slashes', () => {
    expect(storage.publicUrl('abc.webp')).toBe(
      'https://api.example.com/api/uploads/partners/abc.webp',
    );
  });

  it('removes a stored file and tolerates one that is already gone', async () => {
    const key = await storage.save(Buffer.from('x'));

    await storage.remove(key);
    expect(existsSync(join(dir, key))).toBe(false);
    await expect(storage.remove(key)).resolves.toBeUndefined();
  });

  it('refuses keys that could escape the storage directory', async () => {
    const outside = join(dir, '..', `outside-${Date.now()}.webp`);
    writeFileSync(outside, 'keep me');

    await storage.remove(`../${outside.split(/[\\/]/).pop()}`);

    expect(existsSync(outside)).toBe(true);
    rmSync(outside);
  });
});

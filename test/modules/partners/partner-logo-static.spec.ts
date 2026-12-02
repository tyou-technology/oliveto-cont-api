import { Controller, Get, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import helmet from 'helmet';
import { tmpdir } from 'os';
import { join } from 'path';
import * as request from 'supertest';
import { registerPartnerLogoStatic } from '@modules/partners/storage/partner-logo-static.config';

const KEY = '0b9f7c5e-1d2a-4c3b-9e8f-123456789abc.webp';

@Controller('health')
class PingController {
  @Get()
  ping() {
    return 'ok';
  }
}

describe('registerPartnerLogoStatic (HTTP)', () => {
  let app: INestApplication;
  let dir: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'partner-static-'));
    writeFileSync(join(dir, KEY), 'webp-bytes');

    const moduleRef = await Test.createTestingModule({ controllers: [PingController] }).compile();
    const nestApp = moduleRef.createNestApplication<NestExpressApplication>();
    nestApp.use(helmet());
    registerPartnerLogoStatic(nestApp, {
      get: (key: string) => (key === 'PARTNER_LOGO_STORAGE_DIR' ? dir : undefined),
    } as unknown as ConfigService);
    nestApp.setGlobalPrefix('api');
    await nestApp.init();
    app = nestApp;
  });

  afterAll(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('serves a stored logo with immutable cache and cross-origin CORP', async () => {
    const res = await request(app.getHttpServer()).get(`/api/uploads/partners/${KEY}`);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('falls through to a regular 404 for a missing logo (no SPA fallback, no 500)', async () => {
    const res = await request(app.getHttpServer()).get('/api/uploads/partners/missing.webp');
    expect(res.status).toBe(404);
  });

  it('does not list the directory', async () => {
    const res = await request(app.getHttpServer()).get('/api/uploads/partners/');
    expect(res.status).toBe(404);
  });

  it('does not shadow regular API routes', async () => {
    await request(app.getHttpServer()).get('/api/health').expect(200);
  });
});

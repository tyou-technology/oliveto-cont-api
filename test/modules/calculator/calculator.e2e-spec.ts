import { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../../../src/app.module';
import { JwtAuthGuard } from '../../../src/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../src/common/guards/roles.guard';
import { globalValidationPipe } from '../../../src/common/pipes/validation.pipe';

const BASE = '/api/v1/calculadora';
const pdfBuffer = Buffer.from('%PDF-1.7\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('Calculator (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(globalValidationPipe);
    const reflector = app.get(Reflector);
    app.useGlobalGuards(new JwtAuthGuard(reflector), new RolesGuard(reflector));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  let leadId: string;
  let jobId: string;

  it('POST /lead — creates a calculator lead', async () => {
    const res = await request(app.getHttpServer())
      .post(`${BASE}/lead`)
      .send({ nome: 'Francisco', telefone: '11999990000', consentimentoLgpd: true })
      .expect(201);
    expect(res.body.data.leadId).toBeDefined();
    leadId = res.body.data.leadId;
  });

  it('POST /lead — rejects missing LGPD consent', async () => {
    await request(app.getHttpServer())
      .post(`${BASE}/lead`)
      .send({ nome: 'X', telefone: '1', consentimentoLgpd: false })
      .expect(400);
  });

  it('POST /upload — rejects a non-PDF file', async () => {
    await request(app.getHttpServer())
      .post(`${BASE}/upload`)
      .attach('cnis', Buffer.from('not a pdf'), { filename: 'x.txt', contentType: 'text/plain' })
      .expect(400);
  });

  it('POST /upload — accepts a PDF and enqueues the job', async () => {
    const res = await request(app.getHttpServer())
      .post(`${BASE}/upload`)
      .field('leadId', leadId)
      .attach('cnis', pdfBuffer, { filename: 'cnis.pdf', contentType: 'application/pdf' })
      .expect(202);
    expect(res.body.data.jobId).toBeDefined();
    jobId = res.body.data.jobId;
  });

  it('GET /resultado/:jobId — reaches a terminal status', async () => {
    let status = 'PENDING';
    for (let i = 0; i < 20 && (status === 'PENDING' || status === 'PROCESSING'); i++) {
      const res = await request(app.getHttpServer()).get(`${BASE}/resultado/${jobId}`).expect(200);
      status = res.body.data.statusAnalise;
      if (status === 'PENDING' || status === 'PROCESSING') await sleep(500);
    }
    expect(['CONCLUIDA', 'FAILED']).toContain(status);
  });

  it('GET /resultado/:jobId — 404 for unknown job', async () => {
    await request(app.getHttpServer()).get(`${BASE}/resultado/nonexistent`).expect(404);
  });
});

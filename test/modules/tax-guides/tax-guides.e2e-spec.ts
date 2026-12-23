import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import * as request from 'supertest';
import { AppModule } from '../../../src/app.module';
import { JwtAuthGuard } from '../../../src/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../src/common/guards/roles.guard';
import { globalValidationPipe } from '../../../src/common/pipes/validation.pipe';
import { PrismaService } from '../../../src/modules/prisma/prisma.service';
import { SERPRO_GATEWAY } from '../../../src/modules/tax-guides/constants/tax-guides.constants';
import { SandboxSerproGateway } from '../../../src/modules/tax-guides/resource/client/sandbox-serpro.gateway';
import { toSaoPauloDate } from '../../../src/modules/tax-guides/utils/sao-paulo-date.util';

// Needs a real, migrated Postgres (DATABASE_URL) and Redis: the one-at-a-time
// rule is enforced by the database, so a mock would prove nothing.
const CNPJ = '11222333000181';
const OTHER_CNPJ = '12ABC34501DE35';
const EMAIL_SUFFIX = '@tax-guides.e2e';

describe('Tax guides (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const sandbox = new SandboxSerproGateway();
  const emit = jest.fn();
  const tokens: Record<string, string> = {};
  const userIds: Record<string, string> = {};
  let companyId: string;
  let otherCompanyId: string;

  const cleanUp = async () => {
    await prisma.company.deleteMany({ where: { cnpj: { in: [CNPJ, OTHER_CNPJ] } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: EMAIL_SUFFIX } } });
  };

  const call = (method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, as = 'client') =>
    request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${tokens[as]}`);
  const guides = (suffix = '', id = companyId) => `/companies/${id}/tax-guides${suffix}`;
  const issue = (body: object, as = 'client') => call('post', guides(), as).send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SERPRO_GATEWAY)
      .useValue({ emit })
      .overrideProvider(ThrottlerStorage)
      .useValue({ increment: async () => ({ totalHits: 1, timeToExpire: 1 }) })
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(globalValidationPipe);
    const reflector = app.get(Reflector);
    app.useGlobalGuards(new JwtAuthGuard(reflector), new RolesGuard(reflector));
    await app.init();

    prisma = app.get(PrismaService);
    await cleanUp();
    const jwt = new JwtService({ secret: app.get(ConfigService).get('JWT_SECRET') });
    for (const [name, role] of Object.entries({
      admin: Role.ADMIN,
      client: Role.USER,
      stranger: Role.USER,
    })) {
      const email = `${name}${EMAIL_SUFFIX}`;
      const user = await prisma.user.create({ data: { email, name, role, passwordHash: 'x' } });
      userIds[name] = user.id;
      tokens[name] = jwt.sign(
        { sub: user.id, email, role },
        { algorithm: 'HS256', expiresIn: '5m' },
      );
    }
  });

  afterAll(async () => {
    await cleanUp();
    await app.close();
  });

  beforeEach(async () => {
    emit.mockReset().mockImplementation((req) => sandbox.emit(req));
    await prisma.taxGuide.deleteMany({ where: { company: { cnpj: { in: [CNPJ, OTHER_CNPJ] } } } });
  });

  describe('companies', () => {
    it('lets an admin register companies and link a client', async () => {
      const created = await call('post', '/companies', 'admin')
        .send({
          cnpj: '11.222.333/0001-81',
          name: 'Padaria',
          enabledGuides: ['DAS_MEI', 'DCTFWEB', 'DARF'],
        })
        .expect(201);
      expect(created.body.data).toMatchObject({ cnpj: CNPJ, name: 'Padaria', members: [] });
      companyId = created.body.data.id;

      const other = await call('post', '/companies', 'admin')
        .send({ cnpj: OTHER_CNPJ, name: 'Outra', enabledGuides: ['DAS_MEI', 'DARF'] })
        .expect(201);
      otherCompanyId = other.body.data.id;

      // Linking twice is harmless.
      await call('put', `/companies/${companyId}/members/${userIds.client}`, 'admin').expect(204);
      await call('put', `/companies/${companyId}/members/${userIds.client}`, 'admin').expect(204);
    });

    it('refuses an invalid or repeated CNPJ and an unknown user', async () => {
      const body = { name: 'Padaria', enabledGuides: [] };
      await call('post', '/companies', 'admin')
        .send({ ...body, cnpj: '11222333000182' })
        .expect(400);
      const repeated = await call('post', '/companies', 'admin')
        .send({ ...body, cnpj: CNPJ })
        .expect(409);
      expect(repeated.body.error.code).toBe('CNPJ_ALREADY_REGISTERED');
      await call('put', `/companies/${companyId}/members/nobody`, 'admin').expect(404);
      await call('put', `/companies/nothing/members/${userIds.client}`, 'admin').expect(404);
    });

    it('keeps admin routes away from clients', async () => {
      await call('get', '/companies').expect(403);
      await call('get', `/companies/${companyId}`).expect(403);
      await call('post', '/companies').send({}).expect(403);
      await call('patch', `/companies/${companyId}`).send({ name: 'Minha' }).expect(403);
      await call('put', `/companies/${otherCompanyId}/members/${userIds.client}`).expect(403);
      await call('delete', `/companies/${companyId}/members/${userIds.client}`).expect(403);
      await call('post', `/companies/${companyId}/darfs`).send({}).expect(403);
      await request(app.getHttpServer()).get('/api/companies/mine').expect(401);
    });

    it('lists only the companies of the user', async () => {
      const mine = await call('get', '/companies/mine').expect(200);
      expect(mine.body.data).toEqual([
        {
          id: companyId,
          cnpj: CNPJ,
          name: 'Padaria',
          enabledGuides: ['DAS_MEI', 'DCTFWEB', 'DARF'],
        },
      ]);
      expect((await call('get', '/companies/mine', 'stranger')).body.data).toEqual([]);
    });

    it('lets an admin list, read and update', async () => {
      const list = await call('get', '/companies?limit=100', 'admin').expect(200);
      expect(list.body.data.map((c) => c.id)).toEqual(
        expect.arrayContaining([companyId, otherCompanyId]),
      );
      const updated = await call('patch', `/companies/${companyId}`, 'admin')
        .send({ name: 'Padaria <b>Sol</b>' })
        .expect(200);
      expect(updated.body.data).toMatchObject({
        name: 'Padaria Sol',
        enabledGuides: ['DAS_MEI', 'DCTFWEB', 'DARF'],
      });
      const one = await call('get', `/companies/${companyId}`, 'admin').expect(200);
      expect(one.body.data.members).toEqual([
        { id: userIds.client, name: 'client', email: `client${EMAIL_SUFFIX}` },
      ]);
    });
  });

  describe('issuing', () => {
    it('issues, lists, reads and downloads a guide', async () => {
      const res = await issue({ type: 'DAS_MEI', period: '2025-10' }).expect(201);
      const guide = res.body.data;
      expect(guide).toMatchObject({
        companyId,
        type: 'DAS_MEI',
        period: '2025-10',
        darfId: null,
        paymentDate: null,
        documentNumber: expect.any(String),
        dueDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        amounts: { principal: 100, fine: 0, interest: 0, total: 100 },
        notices: [],
        fileName: 'das-mei-2025-10.pdf',
      });
      expect(Object.keys(guide).sort()).toEqual([
        'amounts',
        'companyId',
        'darfId',
        'documentNumber',
        'dueDate',
        'fileName',
        'id',
        'issuedAt',
        'notices',
        'payableUntil',
        'paymentDate',
        'period',
        'pixCode',
        'type',
      ]);
      expect(res.body._links.pdf.href).toBe(guides(`/${guide.id}/pdf`));

      const history = await call('get', guides('?type=DAS_MEI&period=2025-10')).expect(200);
      expect(history.body).toMatchObject({ data: [guide], meta: { page: 1, total: 1 } });
      expect((await call('get', guides('?type=DARF'))).body.data).toEqual([]);
      expect((await call('get', guides(`/${guide.id}`)).expect(200)).body.data).toEqual(guide);

      const pdf = await call('get', guides(`/${guide.id}/pdf`))
        .buffer(true)
        .expect(200);
      expect(pdf.headers['content-type']).toBe('application/pdf');
      expect(pdf.headers['cache-control']).toBe('private, no-store');
      expect(pdf.headers['content-disposition']).toBe('attachment; filename="das-mei-2025-10.pdf"');
      expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');
    });

    it('always sends the CNPJ of the stored company', async () => {
      await issue({ type: 'DAS_MEI', period: '2025-10' }).expect(201);
      expect(emit.mock.calls[0][0].cnpj).toBe(CNPJ);
      await issue({ type: 'DAS_MEI', period: '2025-09', cnpj: OTHER_CNPJ }).expect(400);
    });

    it('recalculates into a new guide and keeps the old one', async () => {
      await issue({ type: 'DAS_MEI', period: '2025-10' }).expect(201);
      const again = await issue({
        type: 'DAS_MEI',
        period: '2025-10',
        paymentDate: toSaoPauloDate(new Date()),
      }).expect(201);
      expect(again.body.data.amounts).toEqual({
        principal: 100,
        fine: 10,
        interest: 5,
        total: 115,
      });
      expect((await call('get', guides())).body.meta.total).toBe(2);
    });

    it('returns null amounts for DCTFWeb', async () => {
      const res = await issue({ type: 'DCTFWEB', period: '2025-13' }).expect(201);
      expect(res.body.data).toMatchObject({
        amounts: null,
        dueDate: null,
        fileName: 'dctfweb-2025-13.pdf',
      });
    });

    it('reuses an identical recent guide, but not an old one', async () => {
      const body = { type: 'DAS_MEI', period: '2025-10' };
      const first = await issue(body).expect(201);
      const second = await issue(body).expect(201);
      expect(second.body.data.id).toBe(first.body.data.id);
      expect(emit).toHaveBeenCalledTimes(1);

      await prisma.taxGuide.update({
        where: { id: first.body.data.id },
        data: { issuedAt: new Date(Date.now() - 61 * 60_000) },
      });
      const third = await issue(body).expect(201);
      expect(third.body.data.id).not.toBe(first.body.data.id);
      expect(emit).toHaveBeenCalledTimes(2);
    });

    it('issues one guide at a time per company under real concurrency', async () => {
      let release: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      emit.mockImplementation(async (req) => {
        await gate;
        return sandbox.emit(req);
      });

      const attempts = ['01', '02', '03', '04', '05', '06', '07', '08'].map((month) =>
        issue({ type: 'DAS_MEI', period: `2025-${month}` }).then((res) => {
          if (res.status === 409) refused += 1;
          if (refused === 7) release();
          return res;
        }),
      );
      let refused = 0;
      const results = await Promise.all(attempts);

      expect(results.filter((res) => res.status === 201)).toHaveLength(1);
      expect(results.filter((res) => res.body.error?.code === 'GUIDE_IN_PROGRESS')).toHaveLength(7);
      expect(emit).toHaveBeenCalledTimes(1);
      expect(await prisma.taxGuide.count({ where: { companyId } })).toBe(1);
      await issue({ type: 'DAS_MEI', period: '2025-09' }).expect(201);
    });

    it('releases a company whose issue was interrupted', async () => {
      const stuck = await prisma.taxGuide.create({
        data: { companyId, type: 'DAS_MEI', period: '2025-10', pendingLock: companyId },
      });
      await issue({ type: 'DAS_MEI', period: '2025-10' }).expect(409);

      await prisma.taxGuide.update({
        where: { id: stuck.id },
        data: { createdAt: new Date(Date.now() - 4 * 60_000) },
      });
      await issue({ type: 'DAS_MEI', period: '2025-10' }).expect(201);
    });

    it.each([
      ['2020-01', 422, 'ALREADY_PAID'],
      ['2020-02', 422, 'DECLARATION_NOT_FOUND'],
      ['2020-03', 422, 'PAYMENT_DATE_REJECTED'],
      ['2020-04', 504, 'GUIDE_PROVIDER_TIMEOUT'],
      ['2020-05', 422, 'AUTHORIZATION_MISSING'],
    ])(
      'answers a refusal for %s with %i %s, hides it from the history and allows a retry',
      async (period, status, code) => {
        const res = await issue({ type: 'DAS_MEI', period }).expect(status);
        expect(res.body.error).toMatchObject({ statusCode: status, code });
        expect((await call('get', guides())).body.data).toEqual([]);
        await issue({ type: 'DAS_MEI', period: '2025-10' }).expect(201);
      },
    );

    it('hides an unexpected provider failure behind a generic error', async () => {
      emit.mockRejectedValue(new Error('socket hang up at 10.0.0.1'));
      const res = await issue({ type: 'DAS_MEI', period: '2025-10' }).expect(502);
      expect(res.body.error.code).toBe('GUIDE_PROVIDER_ERROR');
      expect(JSON.stringify(res.body)).not.toContain('10.0.0.1');
    });

    it('returns the notices of a valid guide', async () => {
      const res = await issue({ type: 'DAS_MEI', period: '2020-06' }).expect(201);
      expect(res.body.data.notices).toEqual(['PARTIAL_ACTIVE_DEBT']);
    });

    it('stops at the daily limit, failures included', async () => {
      await prisma.taxGuide.createMany({
        data: Array.from({ length: 20 }, () => ({ companyId, type: 'DAS_MEI', status: 'FAILED' })),
      });
      const res = await issue({ type: 'DAS_MEI', period: '2025-10' }).expect(429);
      expect(res.body.error.code).toBe('DAILY_LIMIT_REACHED');
      expect(emit).not.toHaveBeenCalled();
    });

    it.each([
      [{ type: 'DAS_SIMPLES', period: '2025-10' }, 422, 'GUIDE_NOT_ENABLED'],
      [{ type: 'DAS_MEI' }, 400, 'INVALID_PERIOD'],
      [
        { type: 'DAS_MEI', period: '2025-10', paymentDate: '2025-10-01' },
        400,
        'INVALID_PAYMENT_DATE',
      ],
      [{ type: 'DAS_MEI', period: '2025-10', paymentDate: '2026-02-30' }, 400, 'BAD_REQUEST'],
      [{ type: 'DAS_MEI', period: '10/2025' }, 400, 'BAD_REQUEST'],
      [{ type: 'NOPE', period: '2025-10' }, 400, 'BAD_REQUEST'],
    ])('refuses %j before calling Serpro', async (body, status, code) => {
      const res = await issue(body).expect(status);
      expect(res.body.error.code).toBe(code);
      expect(emit).not.toHaveBeenCalled();
    });
  });

  describe('access', () => {
    it('answers 404 on every route for a user who is not linked', async () => {
      const guide = (await issue({ type: 'DAS_MEI', period: '2025-10' })).body.data;
      emit.mockClear();
      await issue({ type: 'DAS_MEI', period: '2025-10' }, 'stranger').expect(404);
      await call('get', guides(), 'stranger').expect(404);
      await call('get', guides(`/${guide.id}`), 'stranger').expect(404);
      await call('get', guides(`/${guide.id}/pdf`), 'stranger').expect(404);
      await call('get', `/companies/${companyId}/darfs`, 'stranger').expect(404);
      expect(emit).not.toHaveBeenCalled();
    });

    it('does not reach a guide through another company', async () => {
      const guide = (await issue({ type: 'DAS_MEI', period: '2025-10' })).body.data;
      await call('get', guides(`/${guide.id}`, otherCompanyId), 'admin').expect(404);
      await call('get', guides(`/${guide.id}/pdf`, otherCompanyId), 'admin').expect(404);
    });

    it('lets an admin issue for any company', async () => {
      await call('post', guides('', otherCompanyId), 'admin')
        .send({ type: 'DAS_MEI', period: '2025-10' })
        .expect(201);
    });
  });

  describe('DARF', () => {
    const body = {
      description: 'IRPJ 3º trimestre',
      revenueCode: '0220',
      revenueExtension: '01',
      periodType: 'QUARTERLY',
      period: '03/2026',
      dueDate: '2026-10-30',
      principalAmount: 1000.5,
    };
    const darfs = (id = companyId) => `/companies/${id}/darfs`;
    // First weekday from today on.
    const weekday = () => {
      const day = new Date(`${toSaoPauloDate(new Date())}T00:00:00Z`);
      while ([0, 6].includes(day.getUTCDay())) day.setUTCDate(day.getUTCDate() + 1);
      return day.toISOString().slice(0, 10);
    };

    it('is registered by an admin, issued by the client and then removed', async () => {
      const created = await call('post', darfs(), 'admin').send(body).expect(201);
      const darf = created.body.data;
      expect(darf).toMatchObject({ ...body, quota: null, referenceNumber: null });
      expect((await call('get', darfs()).expect(200)).body.data).toEqual([darf]);

      const order = { type: 'DARF', darfId: darf.id, paymentDate: weekday() };
      const res = await issue(order).expect(201);
      expect(res.body.data).toMatchObject({ darfId: darf.id, period: null, dueDate: '2026-10-30' });
      expect(emit.mock.calls[0][0].dados.valorImposto).toBe('1000.50');

      await call('delete', `${darfs()}/${darf.id}`, 'admin').expect(204);
      await call('delete', `${darfs()}/${darf.id}`, 'admin').expect(404);
      await issue(order).expect(404);
      expect((await call('get', darfs())).body.data).toEqual([]);
      // The issued guide survives.
      await call('get', guides(`/${res.body.data.id}/pdf`)).expect(200);
    });

    it('cannot be issued through another company', async () => {
      const other = await call('post', darfs(otherCompanyId), 'admin').send(body).expect(201);
      await issue({ type: 'DARF', darfId: other.body.data.id, paymentDate: weekday() }).expect(404);
      await call('delete', `${darfs()}/${other.body.data.id}`, 'admin').expect(404);
      expect(emit).not.toHaveBeenCalled();
    });

    it.each([
      ['neither due date nor quota', { dueDate: undefined }],
      ['both due date and quota', { quota: 1 }],
      ['a period that does not match its type', { period: '10/03/2026' }],
      ['a zero amount', { principalAmount: 0 }],
      ['three decimals', { principalAmount: 1.005 }],
      ['a short revenue code', { revenueCode: '220' }],
    ])('refuses %s', async (_name, change) => {
      await call('post', darfs(), 'admin')
        .send({ ...body, ...change })
        .expect(400);
    });
  });

  it('stops access when the client is unlinked', async () => {
    await call('delete', `/companies/${companyId}/members/${userIds.client}`, 'admin').expect(204);
    await call('get', guides()).expect(404);
  });
});

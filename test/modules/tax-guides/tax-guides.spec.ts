import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as Joi from 'joi';
import * as request from 'supertest';
import { IS_PUBLIC_KEY } from '@common/decorators/public.decorator';
import { globalValidationPipe } from '@common/pipes/validation.pipe';
import { SERPRO_ENV_SCHEMA } from '@modules/tax-guides/constants/tax-guides.constants';
import { SerproClient } from '@modules/tax-guides/resource/client/serpro.client';
import { TaxGuidesController } from '@modules/tax-guides/resource/tax-guides.controller';
import { TaxGuidesService } from '@modules/tax-guides/service/tax-guides.service';

// Reply shapes captured from Serpro's public trial API on 2026-12-23.
const PDF = Buffer.from('%PDF-1.5 test').toString('base64');
const detail = {
  numeroDocumento: '07202221401801678',
  dataVencimento: '20190220',
  dataLimiteAcolhimento: '20220831',
  valores: { principal: 55.9, multa: 11.18, juros: 10.71, total: 77.79 },
};
const consolidado = {
  valorPrincipalMoedaCorrente: 1000,
  valorTotalConsolidado: 1458.3,
  valorMultaMora: 200,
  valorJuros: 258.3,
  dataValidadeCalculo: '2022-08-31T00:00:00',
};
const reply = (dados: unknown, messages: [string, string][] = [], httpStatus = 200) => ({
  httpStatus,
  body: {
    dados: dados && JSON.stringify(dados),
    mensagens: messages.map(([codigo, texto]) => ({ codigo, texto })),
  },
});
const SUCCESS = {
  PGMEI: reply([{ pdf: PDF, detalhamento: [detail] }], [['[Sucesso-PGMEI]', 'ok']]),
  PGDASD: reply([{ pdf: PDF, detalhamentoDas: detail }], [['[Sucesso-PGDASD]', 'ok']]),
  DCTFWEB: reply({ PDFByteArrayBase64: PDF }, [['Aviso-DCTFWEB-MG11', 'Emissor executado']]),
  SICALC: reply({ consolidado, darf: PDF }, [['[Sucesso-SICALC]', 'ok']]),
};
const DARF = { revenueCode: '0561', revenueExtension: '07', dueDate: '2026-11-19', amount: 1000.5 };

describe('POST /tax-guides', () => {
  const emit = jest.fn();
  let mode: string;
  let app: INestApplication;

  const post = (body: object) =>
    request(app.getHttpServer())
      .post('/tax-guides')
      .send({ cnpj: '11.222.333/0001-81', period: '2026-10', ...body });
  const generate = async (body: object = {}) => (await post(body).expect(200)).body.data;
  const sent = (system: string) =>
    emit.mock.calls.map(([call]) => call).find((call) => call.idSistema === system);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TaxGuidesController],
      providers: [
        TaxGuidesService,
        { provide: SerproClient, useValue: { emit } },
        { provide: ConfigService, useValue: { get: () => mode } },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(globalValidationPipe);
    await app.init();
  });
  afterAll(() => app.close());

  beforeEach(() => {
    mode = 'production';
    emit.mockReset().mockImplementation(async ({ idSistema }) => SUCCESS[idSistema]);
    // 22:00 on the 23rd in São Paulo, already the 24th in UTC.
    jest.spyOn(Date, 'now').mockReturnValue(new Date('2026-12-24T01:00:00Z').getTime());
  });
  afterEach(() => jest.restoreAllMocks());

  it('requires login', () => {
    const handler = TaxGuidesController.prototype.generate;
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBeUndefined();
  });

  it('generates one document', async () => {
    const data = await generate({ types: ['DAS_MEI'] });
    expect(data).toEqual([
      {
        type: 'DAS_MEI',
        status: 'ISSUED',
        document: {
          fileName: 'das-mei-11222333000181-2026-10.pdf',
          pdfBase64: PDF,
          documentNumber: '07202221401801678',
          dueDate: '2019-02-20',
          payableUntil: '2022-08-31',
          amounts: { principal: 55.9, fine: 11.18, interest: 10.71, total: 77.79 },
          pixCode: null,
          notices: [],
        },
      },
    ]);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(sent('PGMEI')).toEqual({
      cnpj: '11222333000181',
      idSistema: 'PGMEI',
      idServico: 'GERARDASPDF21',
      versaoSistema: '1.0',
      dados: { periodoApuracao: '202610' },
    });
  });

  it('generates all documents, with DARF only when its data is sent', async () => {
    const types = (await generate()).map(({ type }) => type);
    expect(types).toEqual(['DAS_MEI', 'DAS_SIMPLES', 'DCTFWEB']);

    const all = await generate({ darf: DARF });
    expect(all.map(({ type, status }) => `${type} ${status}`)).toEqual([
      'DAS_MEI ISSUED',
      'DAS_SIMPLES ISSUED',
      'DCTFWEB ISSUED',
      'DARF ISSUED',
    ]);
    expect(all[1].document.amounts.total).toBe(77.79);
    expect(all[2].document).toMatchObject({ amounts: null, dueDate: null, notices: [] });
    expect(all[3].document).toMatchObject({
      dueDate: '2026-11-19',
      payableUntil: '2022-08-31',
      amounts: { principal: 1000, fine: 200, interest: 258.3, total: 1458.3 },
    });
  });

  it('recalculates for the payment date, in the format of each service', async () => {
    await generate({ paymentDate: '2026-12-30', darf: DARF });
    const das = { periodoApuracao: '202610', dataConsolidacao: '20261230' };
    expect(sent('PGMEI').dados).toEqual(das);
    expect(sent('PGDASD').dados).toEqual(das);
    expect(sent('DCTFWEB').dados).toEqual({
      categoria: 'GERAL_MENSAL',
      anoPA: '2026',
      mesPA: '10',
      DataAcolhimentoProposta: 20261230,
    });
    expect(sent('SICALC').dados).toEqual({
      codigoReceita: '0561',
      codigoReceitaExtensao: '07',
      tipoPA: 'ME',
      dataPA: '10/2026',
      vencimento: '2026-11-19T00:00:00',
      valorImposto: '1000.50',
      dataConsolidacao: '2026-12-30T00:00:00',
    });
  });

  it('uses the São Paulo day: DARF defaults to it and DAS Simples cannot receive it', async () => {
    await generate({ darf: DARF });
    expect(sent('SICALC').dados.dataConsolidacao).toBe('2026-12-23T00:00:00');
    emit.mockClear();
    await generate({ types: ['DAS_SIMPLES'], paymentDate: '2026-12-23' });
    expect(sent('PGDASD').dados).toEqual({ periodoApuracao: '202610' });
  });

  it('keeps the other documents when one is refused, and passes the reason on', async () => {
    const reason = 'Contribuinte não optante pelo SIMEI.';
    emit.mockImplementation(async ({ idSistema }) =>
      idSistema === 'PGMEI'
        ? reply('', [['[EntradaIncorreta-PGMEI-MSG_23008]', reason]])
        : SUCCESS[idSistema],
    );
    const data = await generate();
    expect(data[0]).toEqual({
      type: 'DAS_MEI',
      status: 'FAILED',
      error: { code: 'REFUSED', message: reason },
    });
    expect(data[1].status).toBe('ISSUED');
  });

  it('returns notices that come with a valid guide', async () => {
    const notice = 'O PA 10/2026 está em débito automático.';
    emit.mockResolvedValue(
      reply(
        [{ pdf: PDF, detalhamento: [detail] }],
        [
          ['[Aviso-PGMEI-MSG_A0002]', notice],
          ['[Sucesso-PGMEI]', 'ok'],
        ],
      ),
    );
    const [{ document }] = await generate({ types: ['DAS_MEI'] });
    expect(document.notices).toEqual([notice]);
  });

  it.each([
    ['a DCTFWeb refusal without prefix', reply('', [['MG08', 'Sem declaração.']]), 'REFUSED'],
    [
      'a missing procuração',
      reply('', [['[AcessoNegado-ICGERENCIADOR-022]', 'secret']], 403),
      'AUTHORIZATION_MISSING',
    ],
    [
      'our own access problem',
      reply('', [['[AcessoNegado-ICGERENCIADOR-016]', 'secret']], 403),
      'PROVIDER_ERROR',
    ],
    ['an internal error', reply('', [['[Erro-PGMEI-MSG_23010]', 'secret']], 500), 'PROVIDER_ERROR'],
    ['an internal DCTFWeb error', reply('', [['MG12', 'secret']]), 'PROVIDER_ERROR'],
    ['a timeout', { httpStatus: 504, body: null }, 'PROVIDER_TIMEOUT'],
    ['unreadable data', { httpStatus: 200, body: { dados: '{oops' } }, 'PROVIDER_ERROR'],
    ['a file that is not a PDF', reply({ PDFByteArrayBase64: 'PGh0bWw+' }), 'PROVIDER_ERROR'],
  ])('reports %s', async (_name, answer, code) => {
    emit.mockResolvedValue(answer);
    const [result] = await generate({ types: ['DCTFWEB'] });
    expect(result).toMatchObject({ status: 'FAILED', error: { code } });
    expect(result.error.message).toBeTruthy();
    expect(result.error.message).not.toContain('secret');
  });

  it('hides a network failure', async () => {
    emit.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.1'));
    const [result] = await generate({ types: ['DAS_MEI'] });
    expect(result.error.code).toBe('PROVIDER_ERROR');
    expect(result.error.message).not.toContain('10.0.0.1');
  });

  it.each<[string, object]>([
    ['a wrong check digit', { cnpj: '11222333000182' }],
    ['repeated digits', { cnpj: '00000000000000' }],
    ['a bad period', { period: '2026-13' }],
    ['an unknown type', { types: ['NOPE'] }],
    ['an empty list', { types: [] }],
    ['a repeated type', { types: ['DAS_MEI', 'DAS_MEI'] }],
    ['a date that does not exist', { paymentDate: '2026-02-30' }],
    ['DARF without its data', { types: ['DARF'] }],
    ['an incomplete DARF', { darf: { ...DARF, amount: 0 } }],
    ['DARF sent as text', { darf: 'x' }],
  ])('answers 400 to %s', async (_name, body) => {
    await post(body).expect(400);
    expect(emit).not.toHaveBeenCalled();
  });

  it('accepts the alphanumeric CNPJ', async () => {
    await generate({ cnpj: '12.abc.345/01de-35', types: ['DAS_MEI'] });
    expect(sent('PGMEI').cnpj).toBe('12ABC34501DE35');
  });

  it('answers 503 when disabled, and fake guides in the sandbox', async () => {
    mode = 'disabled';
    await post({}).expect(503);
    mode = 'sandbox';
    const [issued] = await generate();
    expect(Buffer.from(issued.document.pdfBase64, 'base64').toString()).toContain('SEM VALOR');
    expect((await generate({ period: '2020-01' }))[0].error.code).toBe('REFUSED');
    expect(emit).not.toHaveBeenCalled();
  });
});

describe('SERPRO_ENV_SCHEMA', () => {
  const errorFor = (env: object) =>
    Joi.object({ NODE_ENV: Joi.string(), ...SERPRO_ENV_SCHEMA }).validate(env).error;

  it('needs nothing by default, credentials in production, and refuses the sandbox there', () => {
    expect(errorFor({ NODE_ENV: 'production' })).toBeUndefined();
    expect(errorFor({ NODE_ENV: 'development', SERPRO_MODE: 'sandbox' })).toBeUndefined();
    expect(errorFor({ NODE_ENV: 'production', SERPRO_MODE: 'sandbox' })).toBeDefined();
    expect(errorFor({ SERPRO_MODE: 'production' })).toBeDefined();
  });
});

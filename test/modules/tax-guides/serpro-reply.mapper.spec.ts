import { GuideType } from '@prisma/client';
import { toIssuedDocument } from '@modules/tax-guides/mapper/serpro-reply.mapper';

// Shapes captured from Serpro's public trial API on 2026-12-23.
const PDF = Buffer.from('%PDF-1.5 test');
const pdf = PDF.toString('base64');
const detail = {
  periodoApuracao: '201901',
  numeroDocumento: '07202221401801678',
  dataVencimento: '20190220',
  dataLimiteAcolhimento: '20220831',
  valores: { principal: 55.9, multa: 11.18, juros: 10.71, total: 77.79 },
};
const reply = (dados: unknown, codes: string[], httpStatus = 200, texto = 'x') => ({
  httpStatus,
  body: {
    status: '200',
    dados: typeof dados === 'string' ? dados : JSON.stringify(dados),
    mensagens: codes.map((codigo) => ({ codigo, texto })),
  },
});
const failure = (
  type: GuideType,
  input: ReturnType<typeof reply> | { httpStatus: number; body: unknown },
) => {
  try {
    toIssuedDocument(type, input);
  } catch (err) {
    return err;
  }
  throw new Error('expected a failure');
};

const dasExpected = {
  documentNumber: '07202221401801678',
  dueDate: '2019-02-20',
  payableUntil: '2022-08-31',
  amounts: { principal: 55.9, fine: 11.18, interest: 10.71, total: 77.79 },
  pixCode: null,
  notices: [],
};

describe('toIssuedDocument', () => {
  it('reads DAS MEI, whose detail is a list', () => {
    const doc = toIssuedDocument(
      'DAS_MEI',
      reply([{ pdf, detalhamento: [detail] }], ['[Sucesso-PGMEI]']),
    );
    expect(doc).toMatchObject(dasExpected);
    expect(doc.pdf.equals(PDF)).toBe(true);
    expect(doc.providerCodes).toEqual(['Sucesso-PGMEI']);
  });

  it('reads DAS Simples, whose detail is "detalhamentoDas"', () => {
    const doc = toIssuedDocument(
      'DAS_SIMPLES',
      reply([{ pdf, detalhamentoDas: detail }], ['[Sucesso-PGDASD]']),
    );
    expect(doc).toMatchObject(dasExpected);
  });

  it('reads the documented DAS shape, whose detail is an object', () => {
    expect(toIssuedDocument('DAS_MEI', reply([{ pdf, detalhamento: detail }], []))).toMatchObject(
      dasExpected,
    );
  });

  it('reads DCTFWeb, which only has the PDF', () => {
    const doc = toIssuedDocument(
      'DCTFWEB',
      reply({ PDFByteArrayBase64: pdf }, ['MG11', 'Sucesso-DCTFWEB']),
    );
    expect(doc).toMatchObject({
      documentNumber: null,
      dueDate: null,
      payableUntil: null,
      amounts: null,
    });
  });

  const consolidado = {
    valorPrincipalMoedaCorrente: 1000,
    valorTotalConsolidado: '1458.30',
    valorMultaMora: 200,
    valorJuros: 258.3,
    dataValidadeCalculo: '2022-08-31T00:00:00',
  };

  it('reads DARF with and without document number and Pix', () => {
    expect(
      toIssuedDocument('DARF', reply({ consolidado, darf: pdf }, ['[Sucesso-SICALC]'])),
    ).toMatchObject({
      documentNumber: null,
      pixCode: null,
      payableUntil: '2022-08-31',
      amounts: { principal: 1000, fine: 200, interest: 258.3, total: 1458.3 },
    });
    expect(
      toIssuedDocument(
        'DARF',
        reply({ consolidado, darf: pdf, numeroDocumento: '2208', qrCode: '000201' }, []),
      ),
    ).toMatchObject({ documentNumber: '2208', pixCode: '000201' });
  });

  it('reports notices that come with a valid guide', () => {
    const codes = ['[Aviso-PGMEI-MSG_13012]', '[Aviso-PGMEI-MSG_A0002]', '[Sucesso-PGMEI]'];
    expect(
      toIssuedDocument('DAS_MEI', reply([{ pdf, detalhamento: [detail] }], codes)).notices,
    ).toEqual(['PARTIAL_ACTIVE_DEBT', 'AUTOMATIC_DEBIT']);
  });

  it.each<[GuideType, string, string]>([
    ['DAS_MEI', '[Aviso-PGMEI-MSG_23018]', 'ALREADY_PAID'],
    ['DAS_MEI', '[Aviso-PGMEI-MSG_23017]', 'NOTHING_TO_PAY'],
    ['DAS_MEI', '[Aviso-PGMEI-MSG_23019]', 'NOTHING_TO_PAY'],
    ['DAS_MEI', '[Aviso-PGMEI-MSG_13011]', 'ACTIVE_DEBT'],
    ['DAS_MEI', '[Aviso-PGMEI-MSG_23004]', 'PAYMENT_DATE_REJECTED'],
    ['DAS_MEI', '[EntradaIncorreta-PGMEI-MSG_23008]', 'NOT_ELIGIBLE'],
    ['DAS_MEI', '[EntradaIncorreta-PGMEI-MSG_23015]', 'ANNUAL_DECLARATION_PENDING'],
    ['DAS_MEI', '[Aviso-PGMEI-MSG_A0001]', 'IN_INSTALLMENT_PLAN'],
    ['DAS_MEI', '[Erro-PGMEI-MSG_23099]', 'GUIDE_IN_PROGRESS'],
    ['DAS_MEI', '[Erro-PGMEI-MSG_23010]', 'GUIDE_PROVIDER_ERROR'],
    ['DAS_SIMPLES', '[EntradaIncorreta-PGDASD-MSG_ISN_005]', 'DECLARATION_NOT_FOUND'],
    ['DAS_SIMPLES', '[EntradaIncorreta-PGDASD-MSG_ISN_069]', 'DECLARATION_NOT_FOUND'],
    ['DAS_SIMPLES', '[EntradaIncorreta-PGDASD-MSG_ISN_004]', 'PAYMENT_DATE_REJECTED'],
    ['DAS_SIMPLES', '[EntradaIncorreta-PGDASD-MSG_ISN_066]', 'NOTHING_TO_PAY'],
    ['DAS_SIMPLES', '[EntradaIncorreta-PGDASD-MSG_ISN_008]', 'GUIDE_REJECTED'],
    ['DCTFWEB', 'Aviso-DCTFWEB-MG08', 'DECLARATION_NOT_FOUND'],
    ['DCTFWEB', 'MG10', 'DECLARATION_NOT_FOUND'],
    ['DCTFWEB', 'EntradaIncorreta-DCTFWEB-APIGUIA01', 'DECLARATION_NOT_FOUND'],
    ['DCTFWEB', 'APIGUIA02', 'PAYMENT_DATE_REJECTED'],
    ['DCTFWEB', 'MG04', 'GUIDE_REJECTED'],
    ['DARF', '[AcessoNegado-ICGERENCIADOR-022]', 'AUTHORIZATION_MISSING'],
    ['DARF', '[AcessoNegado-ICGERENCIADOR-016]', 'GUIDE_PROVIDER_ERROR'],
  ])('%s: maps %s to %s', (type, codigo, expected) => {
    const err = failure(type, reply('', [codigo]));
    expect(err.code).toBe(expected);
    expect(err.providerCodes).toEqual([codigo.replace(/[[\]]/g, '')]);
  });

  it('finds the specific reason even when a generic code comes first', () => {
    expect(failure('DCTFWEB', reply('', ['MG04', 'APIGUIA02'])).code).toBe('PAYMENT_DATE_REJECTED');
  });

  it('tells a DARF date refusal by its text, since every Sicalc code is the same', () => {
    const refused = (texto: string) =>
      failure('DARF', reply('', ['[EntradaIncorreta-SICALC]'], 400, texto)).code;
    expect(refused('A data de consolidação é posterior ao limite.')).toBe('PAYMENT_DATE_REJECTED');
    expect(refused('Receita inválida.')).toBe('GUIDE_REJECTED');
  });

  it('never exposes the text sent by Serpro', () => {
    const err = failure('DARF', reply('', ['[Erro-SICALC]'], 500, 'CNPJ 11222333000181 secret'));
    expect(JSON.stringify(err.getResponse())).not.toContain('11222333000181');
  });

  it.each([
    [504, 'GUIDE_PROVIDER_TIMEOUT'],
    [503, 'GUIDE_PROVIDER_UNAVAILABLE'],
    [429, 'GUIDE_PROVIDER_UNAVAILABLE'],
    [500, 'GUIDE_PROVIDER_ERROR'],
    [401, 'GUIDE_PROVIDER_ERROR'],
    [200, 'GUIDE_PROVIDER_ERROR'],
  ])('maps HTTP %i with an unreadable body to %s', (httpStatus, expected) => {
    expect(failure('DAS_MEI', { httpStatus, body: null }).code).toBe(expected);
  });

  it('refuses malformed data and a file that is not a PDF', () => {
    expect(failure('DAS_MEI', reply('{oops', ['[Sucesso-PGMEI]'])).code).toBe(
      'GUIDE_PROVIDER_ERROR',
    );
    const notPdf = Buffer.from('<html>').toString('base64');
    expect(failure('DCTFWEB', reply({ PDFByteArrayBase64: notPdf }, ['MG11'])).code).toBe(
      'GUIDE_PROVIDER_ERROR',
    );
  });
});

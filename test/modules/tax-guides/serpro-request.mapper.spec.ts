import { toSerproRequest } from '@modules/tax-guides/mapper/serpro-request.mapper';
import { GuideOrder } from '@modules/tax-guides/types/guide-order.type';

const TODAY = '2026-12-23';
const order = (overrides: Partial<GuideOrder>): GuideOrder => ({
  type: 'DAS_MEI',
  cnpj: '11222333000181',
  period: '2026-10',
  paymentDate: null,
  darf: null,
  ...overrides,
});
const darf = {
  description: 'IRPJ',
  revenueCode: '0220',
  revenueExtension: '01',
  periodType: 'QUARTERLY' as const,
  period: '03/2026',
  dueDate: '2026-10-30',
  quota: null,
  principalAmount: 1000.5,
  referenceNumber: null,
};

describe('toSerproRequest', () => {
  it('builds DAS MEI', () => {
    expect(toSerproRequest(order({ paymentDate: '2026-12-30' }), TODAY)).toEqual({
      cnpj: '11222333000181',
      idSistema: 'PGMEI',
      idServico: 'GERARDASPDF21',
      versaoSistema: '1.0',
      dados: { periodoApuracao: '202610', dataConsolidacao: '20261230' },
    });
  });

  it('omits the date when none was chosen', () => {
    expect(toSerproRequest(order({}), TODAY).dados).toEqual({ periodoApuracao: '202610' });
  });

  it('builds DAS Simples, and omits today because Serpro only takes a future date', () => {
    const simples = (paymentDate: string) =>
      toSerproRequest(order({ type: 'DAS_SIMPLES', paymentDate }), TODAY);

    expect(simples('2026-12-30')).toMatchObject({
      idSistema: 'PGDASD',
      idServico: 'GERARDAS12',
      versaoSistema: '1.0',
      dados: { periodoApuracao: '202610', dataConsolidacao: '20261230' },
    });
    expect(simples(TODAY).dados).toEqual({ periodoApuracao: '202610' });
  });

  it('builds DCTFWeb with the date as an integer', () => {
    expect(
      toSerproRequest(order({ type: 'DCTFWEB', paymentDate: '2026-12-30' }), TODAY),
    ).toMatchObject({
      idSistema: 'DCTFWEB',
      idServico: 'GERARGUIA31',
      versaoSistema: '1.0',
      dados: {
        categoria: 'GERAL_MENSAL',
        anoPA: '2026',
        mesPA: '10',
        DataAcolhimentoProposta: 20261230,
      },
    });
  });

  it('builds the DCTFWeb 13th salary without a month', () => {
    expect(toSerproRequest(order({ type: 'DCTFWEB', period: '2026-13' }), TODAY).dados).toEqual({
      categoria: 'GERAL_13o_SALARIO',
      anoPA: '2026',
    });
  });

  it('builds DARF with a due date', () => {
    const request = toSerproRequest(
      order({ type: 'DARF', period: null, paymentDate: '2026-12-30', darf }),
      TODAY,
    );
    expect(request).toMatchObject({
      idSistema: 'SICALC',
      idServico: 'CONSOLIDARGERARDARF51',
      versaoSistema: '2.9',
    });
    expect(request.dados).toEqual({
      codigoReceita: '0220',
      codigoReceitaExtensao: '01',
      tipoPA: 'TR',
      dataPA: '03/2026',
      vencimento: '2026-10-30T00:00:00',
      valorImposto: '1000.50',
      dataConsolidacao: '2026-12-30T00:00:00',
    });
  });

  it('builds DARF with a quota instead of a due date', () => {
    const { dados } = toSerproRequest(
      order({
        type: 'DARF',
        period: null,
        paymentDate: '2026-12-30',
        darf: { ...darf, dueDate: null, quota: 2, referenceNumber: '123' },
      }),
      TODAY,
    );
    expect(dados).toMatchObject({ cota: '2', numeroReferencia: '123' });
    expect(dados).not.toHaveProperty('vencimento');
  });
});

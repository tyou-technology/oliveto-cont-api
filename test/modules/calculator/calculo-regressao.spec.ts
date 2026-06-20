import { CalculoService } from '@modules/calculator/service/calculo.service';
import { ReferenceSnapshot } from '@modules/calculator/service/reference-snapshot';
import { Modalidade } from '@prisma/client';
import { FRANCISCO_CNIS } from './__fixtures__/francisco-cnis.fixture';

// Bateria de regressão oficial — "Respostas Seção 15 — Calculadora INSS v1.0"
// (Oliveto). Casos sintéticos A–G de alocação ordenada (§V4) + caso real
// Francisco 01/2022 (§V1). Travam a correção fiscal do motor multi-alíquota.
const officialReference = () =>
  new ReferenceSnapshot(
    [
      { competenciaChave: 202201, teto: 7087.22 },
      { competenciaChave: 202101, teto: 6433.57 },
    ],
    [
      { ano: 2021, salarioDe: 0, salarioAte: 1100.0, aliquota: 0.075, taxaDeduzir: 0 },
      { ano: 2021, salarioDe: 1100.01, salarioAte: 2203.48, aliquota: 0.09, taxaDeduzir: 16.5 },
      { ano: 2021, salarioDe: 2203.49, salarioAte: 3305.22, aliquota: 0.12, taxaDeduzir: 82.61 },
      { ano: 2021, salarioDe: 3305.23, salarioAte: 6433.57, aliquota: 0.14, taxaDeduzir: 148.71 },
    ],
    new Map([
      ['2021|COOPERADO', 0.2],
      ['2021|FILANTROPIA', 0.2],
      ['2021|NAO_COOPERADO', 0.11],
      ['2021|NORMAL', 0.11],
      ['2022|COOPERADO', 0.2],
      ['2022|NAO_COOPERADO', 0.11],
    ]),
  );

const selicStub = () => ({ acumulada: () => 0, lacunasDetectadas: () => [] });

describe('CalculoService — regressão oficial Oliveto', () => {
  let service: CalculoService;

  beforeEach(() => {
    const reference = { carregarSnapshot: jest.fn().mockResolvedValue(officialReference()) };
    const selic = { carregarSnapshot: jest.fn().mockResolvedValue(selicStub()) };
    service = new CalculoService(reference as never, selic as never);
  });

  const recMaximoDe = async (
    fontes: [Modalidade, number][],
    competencia: string,
  ): Promise<number> => {
    const registros = fontes.map(([modalidade, remuneracao], i) => ({
      competencia,
      cnpj: String(i + 1),
      modalidade,
      remuneracao,
    }));
    const r = await service.calcular(registros, new Date('2026-06-18'));
    return r.detalhe.find((d) => d.competencia === competencia)!.recMaximo;
  };

  // Teto 2021 = R$ 6.433,57 (§V4)
  it.each<[string, [Modalidade, number][], number]>([
    ['A — só Cooperado', [[Modalidade.COOPERADO, 8000]], 1286.71],
    ['B — só Não Cooperado', [[Modalidade.NAO_COOPERADO, 8000]], 707.69],
    ['C — só Empregado', [[Modalidade.EMPREGADO_AGENTE_PUBLICO, 8000]], 751.99],
    [
      'D — Empregado + Cooperado',
      [
        [Modalidade.EMPREGADO_AGENTE_PUBLICO, 4000],
        [Modalidade.COOPERADO, 4000],
      ],
      898.0,
    ],
    [
      'E — Cooperado + Não Cooperado',
      [
        [Modalidade.COOPERADO, 4000],
        [Modalidade.NAO_COOPERADO, 4000],
      ],
      1067.69,
    ],
    [
      'F — três modalidades',
      [
        [Modalidade.EMPREGADO_AGENTE_PUBLICO, 2000],
        [Modalidade.COOPERADO, 3000],
        [Modalidade.NAO_COOPERADO, 3000],
      ],
      921.19,
    ],
    [
      'G — soma abaixo do teto',
      [
        [Modalidade.EMPREGADO_AGENTE_PUBLICO, 1000],
        [Modalidade.COOPERADO, 1000],
        [Modalidade.NAO_COOPERADO, 1000],
      ],
      385.0,
    ],
  ])('alocacaoOrdenada_%s', async (_nome, fontes, esperado) => {
    expect(await recMaximoDe(fontes, '06/2021')).toBeCloseTo(esperado, 2);
  });

  it('franciscoCompetencia_01_2022_excesso133_32', async () => {
    const registros = [
      {
        competencia: '01/2022',
        cnpj: 'unimed',
        modalidade: Modalidade.COOPERADO,
        remuneracao: 14259.1,
      },
      {
        competencia: '01/2022',
        cnpj: 'lopes-sartorelli',
        modalidade: Modalidade.NAO_COOPERADO,
        remuneracao: 1212.0,
      },
    ];
    const r = await service.calcular(registros, new Date('2026-06-18'));
    const d = r.detalhe.find((x) => x.competencia === '01/2022')!;
    expect(d.recMaximo).toBeCloseTo(1417.44, 2);
    expect(d.inssPago).toBeCloseTo(1550.76, 2);
    expect(d.excesso).toBeCloseTo(133.32, 2);
    expect(r.fontesPagadorasCount).toBe(2);
  });
});

// Faixas progressivas oficiais 2021–2025 (§V9) para o motor sobre o CNIS real.
const FAIXAS_OFICIAIS: Record<number, [number, number, number, number][]> = {
  2021: [
    [0, 1100, 0.075, 0],
    [1100.01, 2203.48, 0.09, 16.5],
    [2203.49, 3305.22, 0.12, 82.61],
    [3305.23, 6433.57, 0.14, 148.71],
  ],
  2022: [
    [0, 1212, 0.075, 0],
    [1212.01, 2427.35, 0.09, 18.18],
    [2427.36, 3641.03, 0.12, 91],
    [3641.04, 7087.22, 0.14, 163.82],
  ],
  2023: [
    [0, 1320, 0.075, 0],
    [1320.01, 2571.29, 0.09, 19.8],
    [2571.3, 3856.94, 0.12, 96.94],
    [3856.95, 7507.49, 0.14, 174.08],
  ],
  2024: [
    [0, 1412, 0.075, 0],
    [1412.01, 2666.68, 0.09, 21.18],
    [2666.69, 4000.03, 0.12, 101.18],
    [4000.04, 7786.02, 0.14, 181.18],
  ],
  2025: [
    [0, 1518, 0.075, 0],
    [1518.01, 2793.88, 0.09, 22.77],
    [2793.89, 4190.83, 0.12, 106.59],
    [4190.84, 8157.41, 0.14, 190.4],
  ],
};

const referenceCompleta = (): ReferenceSnapshot => {
  const tetos = [
    { competenciaChave: 202501, teto: 8157.41 },
    { competenciaChave: 202401, teto: 7786.02 },
    { competenciaChave: 202301, teto: 7507.49 },
    { competenciaChave: 202201, teto: 7087.22 },
    { competenciaChave: 202101, teto: 6433.57 },
  ];
  const faixas = Object.entries(FAIXAS_OFICIAIS).flatMap(([ano, fs]) =>
    fs.map(([salarioDe, salarioAte, aliquota, taxaDeduzir]) => ({
      ano: Number(ano),
      salarioDe,
      salarioAte,
      aliquota,
      taxaDeduzir,
    })),
  );
  const aliquotas = new Map<string, number>();
  for (const ano of [2021, 2022, 2023, 2024, 2025]) {
    aliquotas.set(`${ano}|COOPERADO`, 0.2);
    aliquotas.set(`${ano}|FILANTROPIA`, 0.2);
    aliquotas.set(`${ano}|NAO_COOPERADO`, 0.11);
    aliquotas.set(`${ano}|NORMAL`, 0.11);
  }
  return new ReferenceSnapshot(tetos, faixas, aliquotas);
};

// RNF14 — regressão integrada sobre o CNIS real do Francisco. Roda apenas quando
// a fixture local (gitignored) existe; alvos SELIC-independentes do doc oficial.
const descreveSeFixture = FRANCISCO_CNIS.length > 0 ? describe : describe.skip;

descreveSeFixture('CalculoService — regressão integrada Francisco (fixture real)', () => {
  let service: CalculoService;

  beforeEach(() => {
    const reference = { carregarSnapshot: jest.fn().mockResolvedValue(referenceCompleta()) };
    const selic = {
      carregarSnapshot: jest
        .fn()
        .mockResolvedValue({ acumulada: () => 0, lacunasDetectadas: () => [] }),
    };
    service = new CalculoService(reference as never, selic as never);
  });

  it('janela2021a2025_ref2026_bateAlvosOficiais', async () => {
    const r = await service.calcular(FRANCISCO_CNIS, new Date('2026-06-15'));
    const maior = [...r.detalhe]
      .filter((d) => !d.prescrito)
      .sort((a, b) => b.excesso - a.excesso)[0];

    expect(r.totalPrincipal).toBeCloseTo(12132.84, 2);
    expect(r.competenciasComCredito).toBe(51);
    expect(maior.competencia).toBe('07/2025');
    expect(maior.excesso).toBeCloseTo(713.85, 2);
  });
});

import { CalculoService } from '@modules/calculator/service/calculo.service';
import { ReferenceSnapshot } from '@modules/calculator/service/reference-snapshot';
import { Modalidade } from '@prisma/client';

const referenceSnapshot = () =>
  new ReferenceSnapshot(
    [
      { competenciaChave: 202501, teto: 8157.41 },
      { competenciaChave: 202101, teto: 6433.57 },
    ],
    [],
    new Map([
      ['2021|COOPERADO', 0.2],
      ['2021|NAO_COOPERADO', 0.11],
    ]),
  );

const selicStub = (taxa: number) => ({
  acumulada: () => taxa,
  lacunasDetectadas: () => [],
});

describe('CalculoService', () => {
  let service: CalculoService;
  let reference: { carregarSnapshot: jest.Mock };
  let selic: { carregarSnapshot: jest.Mock };

  beforeEach(() => {
    reference = { carregarSnapshot: jest.fn().mockResolvedValue(referenceSnapshot()) };
    selic = { carregarSnapshot: jest.fn() };
    service = new CalculoService(reference as never, selic as never);
  });

  it('cutoff_junho2026_retorna202106', () => {
    expect(CalculoService.cutoff(new Date('2026-06-18'))).toBe(202106);
  });

  it('recolhimentoMaximo_modalidadeUnicaCooperado_igualTetoVezes20pct', () => {
    // teto 6433.57, só cooperado 80000 -> 6433.57 * 0.20 = 1286.714
    const rec = service.recolhimentoMaximo({
      rem: { remEmp: 0, remCoop: 80000, remNcoop: 0 },
      teto: 6433.57,
      coopRate: 0.2,
      ncoopRate: 0.11,
      recEmp: 0,
    });
    expect(rec).toBeCloseTo(1286.71, 2);
  });

  it('recolhimentoMaximo_misto_alocaTetoNaOrdem', () => {
    // teto 2025 8157.41; coop 6000 -> 1200; ncoop usa sobra 2157.41 -> 237.32; total 1437.32
    const rec = service.recolhimentoMaximo({
      rem: { remEmp: 0, remCoop: 6000, remNcoop: 9000 },
      teto: 8157.41,
      coopRate: 0.2,
      ncoopRate: 0.11,
      recEmp: 0,
    });
    expect(rec).toBeCloseTo(1437.32, 2);
  });

  it('excessoCompetencia_10_2021_bate_doc', async () => {
    selic.carregarSnapshot.mockResolvedValue(selicStub(46.62));
    const registros = [
      { competencia: '10/2021', cnpj: '1', modalidade: Modalidade.COOPERADO, remuneracao: 8000 },
      {
        competencia: '10/2021',
        cnpj: '2',
        modalidade: Modalidade.NAO_COOPERADO,
        remuneracao: 4569.9,
      },
    ];
    const r = await service.calcular(registros, new Date('2026-06-18'));
    const d = r.detalhe.find((x) => x.competencia === '10/2021')!;
    expect(d.recMaximo).toBeCloseTo(1286.71, 2);
    expect(d.atualizado).toBeCloseTo(d.excesso * 1.4662, 2);
  });

  it('prescricao_02_2021_excessoVira0NoRestituir', async () => {
    selic.carregarSnapshot.mockResolvedValue(selicStub(50));
    // Doc: 02/2021 prescrita com excesso 1286.71 -> duas fontes cooperado no teto
    // (fonte única jamais excede o próprio teto: base capada em min(rem, teto)).
    const registros = [
      { competencia: '02/2021', cnpj: '1', modalidade: Modalidade.COOPERADO, remuneracao: 80000 },
      { competencia: '02/2021', cnpj: '2', modalidade: Modalidade.COOPERADO, remuneracao: 80000 },
    ];
    const r = await service.calcular(registros, new Date('2026-06-18'));
    const d = r.detalhe.find((x) => x.competencia === '02/2021')!;
    expect(d.prescrito).toBe(true);
    expect(d.excesso).toBeCloseTo(1286.71, 2);
    expect(r.totalPrincipal).toBe(0); // restituível 0, mas aparece no detalhe
    expect(d.atualizado).toBe(0);
  });

  it('revisarManualmente_competenciaComFormaDesconhecida_aflora_no_resultado', async () => {
    selic.carregarSnapshot.mockResolvedValue(selicStub(0));
    const registros = [
      {
        competencia: '10/2021',
        cnpj: '1',
        modalidade: Modalidade.REVISAR,
        remuneracao: 8000,
        revisarManualmente: true,
      },
    ];
    const r = await service.calcular(registros, new Date('2026-06-18'));
    expect(r.revisarManualmente).toBe(true);
    expect(r.detalhe[0].revisarManualmente).toBe(true);
  });

  it('janela_competenciaSemTetoConfigurado_eDescartada', async () => {
    selic.carregarSnapshot.mockResolvedValue(selicStub(0));
    const registros = [
      { competencia: '06/2018', cnpj: '1', modalidade: Modalidade.COOPERADO, remuneracao: 8000 },
      { competencia: '06/2021', cnpj: '1', modalidade: Modalidade.COOPERADO, remuneracao: 8000 },
    ];
    const r = await service.calcular(registros, new Date('2026-06-18'));
    expect(r.detalhe).toHaveLength(1);
    expect(r.detalhe[0].competencia).toBe('06/2021');
  });

  // RNF14 — regressão integrada sobre o CNIS real vive em calculo-regressao.spec.ts
  // (condicional à fixture local gitignored).
});

import { CalculoService } from '@modules/calculator/service/calculo.service';
import { Modalidade } from '@prisma/client';

describe('CalculoService', () => {
  let service: CalculoService;
  let reference: { consultaTeto: jest.Mock; progressiva: jest.Mock };
  let selic: { selicAcumulada: jest.Mock };

  beforeEach(() => {
    reference = { consultaTeto: jest.fn(), progressiva: jest.fn() };
    selic = { selicAcumulada: jest.fn() };
    service = new CalculoService(reference as never, selic as never);
  });

  it('cutoff_junho2026_retorna202106', () => {
    expect(CalculoService.cutoff(new Date('2026-06-18'))).toBe(202106);
  });

  it('recolhimentoMaximo_modalidadeUnicaCooperado_igualTetoVezes20pct', () => {
    // teto 6433.57, só cooperado 80000 -> 6433.57 * 0.20 = 1286.714
    const rec = service.recolhimentoMaximo(
      { remEmp: 0, remCoop: 80000, remNcoop: 0 },
      6433.57,
      2021,
    );
    expect(rec).toBeCloseTo(1286.71, 2);
  });

  it('recolhimentoMaximo_misto_alocaTetoNaOrdem', () => {
    // teto 2025 8157.41; coop 6000 -> 1200; ncoop usa sobra 2157.41 -> 237.32; total 1437.32
    const rec = service.recolhimentoMaximo(
      { remEmp: 0, remCoop: 6000, remNcoop: 9000 },
      8157.41,
      2025,
    );
    expect(rec).toBeCloseTo(1437.32, 2);
  });

  it('excessoCompetencia_10_2021_bate_doc', async () => {
    reference.consultaTeto.mockResolvedValue(6433.57);
    selic.selicAcumulada.mockResolvedValue(46.62);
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
    reference.consultaTeto.mockResolvedValue(6433.57);
    selic.selicAcumulada.mockResolvedValue(50);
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

  // RNF14 — regressão Francisco: integrado (ReferenceService/SelicService reais +
  // banco semeado), alvos em test/.../__fixtures__/francisco-cnis.fixture.ts.
  // Converter quando a Oliveto fornecer os RegistroCnis[] reais do extrato.
  it.todo('regressaoFrancisco_janela2021a2025_bateTotais');
});

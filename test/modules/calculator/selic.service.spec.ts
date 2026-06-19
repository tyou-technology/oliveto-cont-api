import { SelicService } from '@modules/calculator/service/selic.service';

describe('SelicService', () => {
  let service: SelicService;
  let repo: { findByChave: jest.Mock; upsertMany: jest.Mock; findMany: jest.Mock };

  beforeEach(() => {
    repo = { findByChave: jest.fn(), upsertMany: jest.fn(), findMany: jest.fn() };
    service = new SelicService(repo as never);
  });

  it('proximoMes_dezembro_viraJaneiroProximoAno', () => {
    expect(SelicService.proximoMes(202112)).toBe(202201);
    expect(SelicService.proximoMes(202105)).toBe(202106);
  });

  it('selicAcumulada_somaDoMesSeguinteAoRecolhimentoMais1PorCento', async () => {
    // competência 10/2021, referência 06/2026: soma 12/2021..05/2026 + 1%
    repo.findMany.mockResolvedValue([
      { competenciaChave: 202112, taxaMensal: 0.5 },
      { competenciaChave: 202201, taxaMensal: 0.5 },
    ]);
    const acum = await service.selicAcumulada(202110, 202606);
    // 0.5 + 0.5 (apenas os meses retornados) + 1.0 fixo = 2.0
    expect(acum).toBeCloseTo(2.0, 4);
  });

  it('selicAcumulada_buscaJanelaCorreta_c2_ate_rMenos1', async () => {
    repo.findMany.mockResolvedValue([]);
    await service.selicAcumulada(202110, 202606);
    expect(repo.findMany).toHaveBeenCalledWith(202112, 202606);
  });

  it('selicMensal_mesFaltante_retornaZero', async () => {
    repo.findByChave.mockResolvedValue(null);
    await expect(service.selicMensal(202110)).resolves.toBe(0);
  });
});

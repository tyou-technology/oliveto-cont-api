import { SelicService } from '@modules/calculator/service/selic.service';

describe('SelicService', () => {
  let service: SelicService;
  let repo: { findAll: jest.Mock; upsertMany: jest.Mock };
  let client: { buscarSerie4390: jest.Mock };

  beforeEach(() => {
    repo = { findAll: jest.fn(), upsertMany: jest.fn().mockResolvedValue(1) };
    client = { buscarSerie4390: jest.fn() };
    service = new SelicService(repo as never, client as never);
  });

  it('carregarSnapshot_constroiSnapshotConsultavelComAsTaxas', async () => {
    repo.findAll.mockResolvedValue([{ competenciaChave: 202112, taxaMensal: 0.5 }]);
    const snapshot = await service.carregarSnapshot();
    // início 12/2021, referência 01/2022 -> soma 0.5 + 1% fixo
    expect(snapshot.acumulada(202110, 202201)).toBeCloseTo(1.5, 4);
  });

  it('sincronizarSelic_normalizaItensDaSerie4390EPersiste', async () => {
    client.buscarSerie4390.mockResolvedValue([{ data: '01/12/2021', valor: '0,5' }]);
    await service.sincronizarSelic('01/01/2021', '31/12/2021');
    expect(client.buscarSerie4390).toHaveBeenCalledWith('01/01/2021', '31/12/2021');
    expect(repo.upsertMany).toHaveBeenCalledWith([{ competenciaChave: 202112, taxaMensal: 0.5 }]);
  });

  it('sincronizarSelic_clienteFalha_retornaZeroSemPropagar', async () => {
    client.buscarSerie4390.mockRejectedValue(new Error('network'));
    await expect(service.sincronizarSelic('01/01/2021', '31/12/2021')).resolves.toBe(0);
    expect(repo.upsertMany).not.toHaveBeenCalled();
  });
});

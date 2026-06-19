import { ReferenceService } from '@modules/calculator/service/reference.service';
import { ReferenceRepository } from '@modules/calculator/repository/reference.repository';
import { Modalidade } from '@prisma/client';

describe('ReferenceService', () => {
  let service: ReferenceService;
  let repo: jest.Mocked<ReferenceRepository>;

  beforeEach(() => {
    repo = {
      findAllTetos: jest.fn().mockResolvedValue([{ competenciaChave: 202101, teto: 6433.57 }]),
      findAllFaixas: jest.fn().mockResolvedValue([
        {
          ano: 2021,
          salarioDe: 3305.23,
          salarioAte: 6433.57,
          aliquota: 0.14,
          taxaDeduzir: 148.71,
        },
      ]),
      findAllAliquotas: jest
        .fn()
        .mockResolvedValue([{ ano: 2021, modalidade: Modalidade.COOPERADO, percentual: 0.2 }]),
    } as unknown as jest.Mocked<ReferenceRepository>;
    service = new ReferenceService(repo);
  });

  it('carregarSnapshot_carregaReferenciasEMontaSnapshotConsultavel', async () => {
    const snapshot = await service.carregarSnapshot();

    expect(snapshot.tetoVigente(202110)).toBe(6433.57);
    expect(snapshot.aliquotaFlat(Modalidade.COOPERADO, 2021)).toBe(0.2);
    expect(snapshot.progressiva(6433.57, 2021)).toBeCloseTo(751.99, 2);
  });

  it('carregarSnapshot_competenciaSemTeto_lancaAoConsultar', async () => {
    repo.findAllTetos.mockResolvedValue([]);
    const snapshot = await service.carregarSnapshot();
    expect(() => snapshot.tetoVigente(202110)).toThrow();
  });
});

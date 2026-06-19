import { ReferenceService } from '@modules/calculator/service/reference.service';
import { ReferenceRepository } from '@modules/calculator/repository/reference.repository';
import { Modalidade } from '@prisma/client';

describe('ReferenceService', () => {
  let service: ReferenceService;
  let repo: jest.Mocked<ReferenceRepository>;

  beforeEach(() => {
    repo = {
      findTetoVigente: jest.fn(),
      findFaixa: jest.fn(),
      findAliquota: jest.fn(),
    } as unknown as jest.Mocked<ReferenceRepository>;
    service = new ReferenceService(repo);
  });

  it('consultaTeto_competenciaMeio2021_retornaTeto2021', async () => {
    repo.findTetoVigente.mockResolvedValue({ teto: 6433.57 } as never);
    await expect(service.consultaTeto(202110)).resolves.toBe(6433.57);
    expect(repo.findTetoVigente).toHaveBeenCalledWith(202110);
  });

  it('progressiva_baseNaUltimaFaixa2021_aplicaMetodoDeducao', async () => {
    repo.findFaixa.mockResolvedValue({ aliquota: 0.14, taxaDeduzir: 148.71 } as never);
    // 6433.57 * 0.14 - 148.71 = 751.99
    await expect(service.progressiva(6433.57, 2021)).resolves.toBeCloseTo(751.99, 2);
  });

  it('consultaTeto_semTeto_lancaCompetenciaSemTetoException', async () => {
    repo.findTetoVigente.mockResolvedValue(null);
    await expect(service.consultaTeto(190001)).rejects.toThrow();
  });

  it('aliquotaFlat_cooperado2021_retorna0_20', async () => {
    repo.findAliquota.mockResolvedValue({ percentual: 0.2 } as never);
    await expect(service.aliquotaFlat(Modalidade.COOPERADO, 2021)).resolves.toBe(0.2);
  });
});

import { ResultController } from '@modules/calculator/resource/result.controller';
import { JobNotFoundException } from '@modules/calculator/exception/job-not-found.exception';

describe('ResultController', () => {
  let controller: ResultController;
  let jobRepo: { findById: jest.Mock };

  beforeEach(() => {
    jobRepo = { findById: jest.fn() };
    controller = new ResultController(jobRepo as never);
  });

  it('result_jobInexistente_lancaJobNotFound', async () => {
    jobRepo.findById.mockResolvedValue(null);
    await expect(controller.result('nope', undefined)).rejects.toThrow(JobNotFoundException);
  });

  it('result_jobProcessing_retornaStatusSemPayload', async () => {
    jobRepo.findById.mockResolvedValue({ id: 'j', status: 'PROCESSING', resultado: null });
    const r = await controller.result('j', undefined);
    expect(r.data.statusAnalise).toBe('PROCESSING');
  });

  it('result_jobConcluida_retornaPayloadCompleto', async () => {
    jobRepo.findById.mockResolvedValue({
      id: 'j',
      status: 'CONCLUIDA',
      resultado: { totalPrincipal: 10, competenciasComCredito: 3 },
    });
    const r = await controller.result('j', undefined);
    expect(r.data.statusAnalise).toBe('CONCLUIDA');
    expect((r.data as Record<string, unknown>).totalPrincipal).toBe(10);
  });
});

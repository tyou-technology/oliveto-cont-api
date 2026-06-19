import { CalculatorOrchestratorService } from '@modules/calculator/service/calculator-orchestrator.service';

describe('CalculatorOrchestratorService', () => {
  let orchestrator: CalculatorOrchestratorService;
  let parser: { extrair: jest.Mock };
  let calculo: { calcular: jest.Mock };
  let storage: { read: jest.Mock; discard: jest.Mock };
  let jobRepo: { markProcessing: jest.Mock; markConcluida: jest.Mock; markFailed: jest.Mock };

  beforeEach(() => {
    parser = { extrair: jest.fn() };
    calculo = { calcular: jest.fn() };
    storage = { read: jest.fn(), discard: jest.fn() };
    jobRepo = { markProcessing: jest.fn(), markConcluida: jest.fn(), markFailed: jest.fn() };
    orchestrator = new CalculatorOrchestratorService(
      parser as never,
      calculo as never,
      storage as never,
      jobRepo as never,
    );
  });

  it('processar_happyPath_persisteResultadoDescartaArquivoEMarcaConcluida', async () => {
    storage.read.mockResolvedValue(Buffer.from('pdf'));
    parser.extrair.mockResolvedValue([{ competencia: '10/2021' }]);
    const resultado = { totalPrincipal: 10 };
    calculo.calcular.mockResolvedValue(resultado);

    await orchestrator.processar('job1', '/tmp/job1.pdf');

    expect(jobRepo.markProcessing).toHaveBeenCalledWith('job1');
    expect(jobRepo.markConcluida).toHaveBeenCalledWith('job1', resultado);
    expect(storage.discard).toHaveBeenCalledWith('/tmp/job1.pdf');
    expect(jobRepo.markFailed).not.toHaveBeenCalled();
  });

  it('processar_erroNoParser_marcaFailedEAindaDescartaArquivo', async () => {
    storage.read.mockResolvedValue(Buffer.from('pdf'));
    parser.extrair.mockRejectedValue(new Error('boom'));

    await orchestrator.processar('job1', '/tmp/job1.pdf');

    expect(jobRepo.markFailed).toHaveBeenCalledWith('job1', 'boom');
    expect(storage.discard).toHaveBeenCalledWith('/tmp/job1.pdf');
    expect(jobRepo.markConcluida).not.toHaveBeenCalled();
  });
});

import { CalcLeadController } from '@modules/calculator/resource/calc-lead.controller';

describe('CalcLeadController', () => {
  let controller: CalcLeadController;
  let leadsService: { createFromCalculator: jest.Mock; enrichWithCalculation: jest.Mock };
  let jobRepo: { findLatestConcludedByLead: jest.Mock };

  beforeEach(() => {
    leadsService = {
      createFromCalculator: jest
        .fn()
        .mockResolvedValue({ id: 'lead1', origin: 'CALCULADORA_INSS' }),
      enrichWithCalculation: jest.fn().mockResolvedValue({ id: 'lead1' }),
    };
    jobRepo = { findLatestConcludedByLead: jest.fn() };
    controller = new CalcLeadController(leadsService as never, jobRepo as never);
  });

  it('createLead_dadosValidos_criaLeadERetornaLeadId', async () => {
    const dto = { nome: 'Ana', telefone: '11999990000', consentimentoLgpd: true };
    const res = await controller.createLead(dto, undefined);
    expect(leadsService.createFromCalculator).toHaveBeenCalledWith(dto);
    expect(res.data.leadId).toBe('lead1');
  });

  it('contato_comJobConcluido_enriqueceComAgregadosEEmail', async () => {
    jobRepo.findLatestConcludedByLead.mockResolvedValue({
      resultado: {
        totalPrincipal: 100,
        totalAtualizadoSelic: 120,
        totalPrescrito: 0,
        competenciasComCredito: 5,
        maiorExcessoMensal: 50,
        periodoAnalisado: { inicio: '01/2021', fim: '12/2025' },
        modalidades: ['COOPERADO'],
        resumoPorAno: [],
      },
    });

    await controller.contato('lead1', { email: 'ana@example.com' }, undefined);

    expect(leadsService.enrichWithCalculation).toHaveBeenCalledWith(
      'lead1',
      expect.objectContaining({
        valorAtualizado: 120,
        valorPrincipal: 100,
        email: 'ana@example.com',
      }),
    );
  });

  it('contato_semJobConcluido_enriqueceApenasComEmail', async () => {
    jobRepo.findLatestConcludedByLead.mockResolvedValue(null);
    await controller.contato('lead1', { email: 'ana@example.com' }, undefined);
    expect(leadsService.enrichWithCalculation).toHaveBeenCalledWith('lead1', {
      email: 'ana@example.com',
    });
  });
});

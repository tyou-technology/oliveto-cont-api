import { Prisma } from '@prisma/client';
import { CalculoResultado } from '@modules/calculator/types/calculo-resultado.type';
import { LeadCalculationInput } from '@modules/leads/types/lead-calculation.type';

export function resultadoToLeadInput(
  resultado: CalculoResultado,
): Omit<LeadCalculationInput, 'email'> {
  return {
    valorAtualizado: resultado.totalAtualizadoSelic,
    valorPrincipal: resultado.totalPrincipal,
    totalPrescrito: resultado.totalPrescrito,
    competenciasComCredito: resultado.competenciasComCredito,
    maiorExcessoMensal: resultado.maiorExcessoMensal,
    periodoAnalisado: resultado.periodoAnalisado as unknown as Prisma.InputJsonValue,
    modalidades: resultado.modalidades as unknown as Prisma.InputJsonValue,
    resumoPorAno: resultado.resumoPorAno as unknown as Prisma.InputJsonValue,
  };
}

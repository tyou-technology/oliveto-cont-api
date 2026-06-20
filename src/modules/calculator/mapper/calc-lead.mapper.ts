import { Prisma } from '@prisma/client';
import { CalculoResultado } from '@modules/calculator/types/calculo-resultado.type';
import { LeadCalculationInput } from '@modules/leads/types/lead-calculation.type';

// Fronteira única entre CalculoResultado e o JSON não-tipado do Prisma.
// Concentra aqui os casts inevitáveis para que serviços e controllers não os
// repitam.
export function resultadoToJson(resultado: CalculoResultado): Prisma.InputJsonValue {
  return resultado as unknown as Prisma.InputJsonValue;
}

export function parseResultado(
  value: Prisma.JsonValue | null | undefined,
): CalculoResultado | null {
  return (value as unknown as CalculoResultado) ?? null;
}

export function resultadoToLeadInput(
  resultado: CalculoResultado,
): Omit<LeadCalculationInput, 'email'> {
  return {
    valorAtualizado: resultado.totalAtualizadoSelic,
    valorPrincipal: resultado.totalPrincipal,
    totalPrescrito: resultado.totalPrescrito,
    competenciasComCredito: resultado.competenciasComCredito,
    maiorExcessoMensal: resultado.maiorExcessoMensal,
    fontesPagadorasCount: resultado.fontesPagadorasCount,
    periodoAnalisado: resultado.periodoAnalisado as unknown as Prisma.InputJsonValue,
    modalidades: resultado.modalidades as unknown as Prisma.InputJsonValue,
    resumoPorAno: resultado.resumoPorAno as unknown as Prisma.InputJsonValue,
  };
}

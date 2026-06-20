import { Prisma } from '@prisma/client';

export type CreateCalculatorLeadInput = {
  nome: string;
  telefone: string;
  consentimentoLgpd: boolean;
};

export type LeadCalculationInput = {
  valorAtualizado: number;
  valorPrincipal: number;
  totalPrescrito: number;
  competenciasComCredito: number;
  maiorExcessoMensal: number;
  fontesPagadorasCount: number;
  periodoAnalisado: Prisma.InputJsonValue;
  modalidades: Prisma.InputJsonValue;
  resumoPorAno: Prisma.InputJsonValue;
  email?: string;
};

import { Modalidade } from '@prisma/client';

export type RegistroCnis = {
  competencia: string; // 'MM/AAAA'
  cnpj: string;
  modalidade: Modalidade;
  remuneracao: number;
  revisarManualmente?: boolean;
};

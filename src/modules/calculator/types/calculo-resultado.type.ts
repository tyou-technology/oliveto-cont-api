import { Modalidade } from '@prisma/client';
import { CompetenciaDetalhe } from '@modules/calculator/types/competencia-detalhe.type';

export type ResumoAno = {
  ano: number;
  valorAtualizado: number;
  competencias: number;
};

export type CalculoResultado = {
  totalPrincipal: number;
  totalAtualizadoSelic: number;
  totalPrescrito: number;
  competenciasComCredito: number;
  maiorExcessoMensal: number;
  fontesPagadorasCount: number;
  periodoAnalisado: { inicio: string; fim: string };
  modalidades: Modalidade[];
  revisarManualmente: boolean;
  resumoPorAno: ResumoAno[];
  detalhe: CompetenciaDetalhe[];
};

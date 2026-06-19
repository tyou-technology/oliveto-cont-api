import { Modalidade } from '@prisma/client';

// Alíquota de Recolhimento Máximo por modalidade flat (consome teto).
export const COOP_RATE = 0.2; // Cooperado / Filantropia
export const NCOOP_RATE = 0.11; // Não Cooperado / Normal

// Alíquota aplicada na fonte por modalidade (RPPS/REVISAR = 0%; progressiva
// é tratada separadamente para EMPREGADO_AGENTE_PUBLICO).
export const ALIQUOTA_FLAT: Record<Modalidade, number> = {
  [Modalidade.COOPERADO]: 0.2,
  [Modalidade.FILANTROPIA]: 0.2,
  [Modalidade.NAO_COOPERADO]: 0.11,
  [Modalidade.NORMAL]: 0.11,
  [Modalidade.EMPREGADO_AGENTE_PUBLICO]: 0,
  [Modalidade.RPPS]: 0,
  [Modalidade.REVISAR]: 0,
};

export const MODALIDADES_COOP: Modalidade[] = [Modalidade.COOPERADO, Modalidade.FILANTROPIA];
export const MODALIDADES_NCOOP: Modalidade[] = [Modalidade.NAO_COOPERADO, Modalidade.NORMAL];

// Mapa Forma (CNIS, normalizada: minúsculas, sem acento) → Modalidade.
// Decidido pela coluna "Forma", NUNCA pelo regime do CNPJ.
export const FORMA_TO_MODALIDADE: Record<string, Modalidade> = {
  cooperado: Modalidade.COOPERADO,
  filantropia: Modalidade.FILANTROPIA,
  'nao cooperado': Modalidade.NAO_COOPERADO,
  normal: Modalidade.NORMAL,
  empregado: Modalidade.EMPREGADO_AGENTE_PUBLICO,
  'agente publico': Modalidade.EMPREGADO_AGENTE_PUBLICO,
  rpps: Modalidade.RPPS,
};

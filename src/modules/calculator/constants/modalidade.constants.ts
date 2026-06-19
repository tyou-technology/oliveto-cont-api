import { Modalidade } from '@prisma/client';

// Classificação de modalidades por grupo de alocação do teto. As ALÍQUOTAS
// (percentuais) são canônicas no banco (tabela Aliquota, semeada) e lidas via
// ReferenceSnapshot — aqui ficam apenas os agrupamentos, não as taxas.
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

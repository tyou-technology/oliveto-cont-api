import { RegistroCnis } from '@modules/calculator/types/registro-cnis.type';

/**
 * Regressão obrigatória (RNF14) — caso Francisco, janela 01/2021–12/2025.
 *
 * Alvos esperados (Seção 8 do doc técnico, tolerância de centavos):
 *   totalPrincipal         = 12132.84
 *   totalAtualizadoSelic   = 14424.63
 *   competenciasComCredito = 51
 *   maiorExcessoMensal     = 713.85 (07/2025)
 *
 * TODO(Oliveto): exportar os RegistroCnis[] reais do CNIS do Francisco para cá
 * e converter o `it.todo` correspondente em teste integrado (ReferenceService +
 * SelicService reais sobre banco de teste semeado).
 */
export const FRANCISCO_CNIS: RegistroCnis[] = [];

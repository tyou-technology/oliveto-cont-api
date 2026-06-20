import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { RegistroCnis } from '@modules/calculator/types/registro-cnis.type';

/**
 * Regressão obrigatória (RNF14) — caso Francisco, janela 01/2021–12/2025.
 *
 * Os RegistroCnis[] reais (extraídos do PDF do CNIS com `ParserCnisService`)
 * contêm dados pessoais (CNPJs + remunerações) e por isso NÃO são versionados:
 * ficam em `francisco-cnis.local.json` (gitignored). Quando o arquivo existe, a
 * regressão integrada roda; quando ausente (ex.: CI sem o arquivo), faz skip.
 *
 * Para (re)gerar localmente: parsear `Extrato CNIS.pdf` e filtrar 2021–2025.
 *
 * Alvos oficiais reconciliados a partir do PDF real (ref. 03–10/2026):
 *   totalPrincipal         = 12132.84
 *   competenciasComCredito = 51
 *   maiorExcessoMensal     = 713.85 (07/2025)
 * O `totalAtualizadoSelic` do doc (14424.63) depende da data de referência e da
 * vintage da SELIC — não é ancorado aqui (a própria RFB recalcula na transmissão).
 */
const LOCAL_FIXTURE = join(__dirname, 'francisco-cnis.local.json');

export const FRANCISCO_CNIS: RegistroCnis[] = existsSync(LOCAL_FIXTURE)
  ? (JSON.parse(readFileSync(LOCAL_FIXTURE, 'utf-8')) as RegistroCnis[])
  : [];

import { PrismaClient, Modalidade } from '@prisma/client';

const TETO_POR_VIGENCIA = [
  { ano: 2021, teto: 6433.57, legislacao: 'Portaria SEPRT/ME 477/21' },
  { ano: 2022, teto: 7087.22, legislacao: 'Portaria MTP 12/22' },
  { ano: 2023, teto: 7507.49, legislacao: 'Portaria MPS/MF 26/23' },
  { ano: 2024, teto: 7786.02, legislacao: 'Portaria MPS/MF 02/24' },
  { ano: 2025, teto: 8157.41, legislacao: 'Portaria MPS/MF 06/25' },
  { ano: 2026, teto: 8475.55, legislacao: 'Portaria Interministerial MPS/MF 13, de 09/01/2026' },
];

// Faixas progressivas por ano (método da parcela a deduzir). 2026 confirmado no doc.
// ATENÇÃO (V9): faixas 2021–2025 devem ser confirmadas com a Oliveto antes do go-live.
const FAIXAS_POR_ANO: Record<number, { de: number; ate: number; aliquota: number; deduzir: number }[]> = {
  2021: [
    { de: 0, ate: 1100.0, aliquota: 0.075, deduzir: 0.0 },
    { de: 1100.01, ate: 2203.48, aliquota: 0.09, deduzir: 16.5 },
    { de: 2203.49, ate: 3305.22, aliquota: 0.12, deduzir: 82.6 },
    { de: 3305.23, ate: 6433.57, aliquota: 0.14, deduzir: 148.71 },
  ],
  2026: [
    { de: 0, ate: 1621.0, aliquota: 0.075, deduzir: 0.0 },
    { de: 1621.01, ate: 2902.84, aliquota: 0.09, deduzir: 24.32 },
    { de: 2902.85, ate: 4354.27, aliquota: 0.12, deduzir: 111.4 },
    { de: 4354.28, ate: 8475.55, aliquota: 0.14, deduzir: 198.49 },
  ],
  // TODO(V9): preencher 2022, 2023, 2024, 2025 com valores oficiais antes do go-live.
};

// Alíquotas planas por modalidade. REVISAR (Forma vazia/desconhecida) usa 0% +
// é sinalizada para revisão manual pelo motor — distinta de RPPS (excluída).
const FLAT_ALIQUOTAS: { modalidade: Modalidade; percentual: number }[] = [
  { modalidade: Modalidade.COOPERADO, percentual: 0.2 },
  { modalidade: Modalidade.FILANTROPIA, percentual: 0.2 },
  { modalidade: Modalidade.NAO_COOPERADO, percentual: 0.11 },
  { modalidade: Modalidade.NORMAL, percentual: 0.11 },
  { modalidade: Modalidade.RPPS, percentual: 0.0 },
  { modalidade: Modalidade.REVISAR, percentual: 0.0 },
];

export async function seedCalculatorReference(prisma: PrismaClient): Promise<void> {
  for (const t of TETO_POR_VIGENCIA) {
    const competenciaChave = t.ano * 100 + 1; // 01/AAAA
    await prisma.teto.upsert({
      where: { competenciaChave },
      update: { teto: t.teto, legislacao: t.legislacao },
      create: {
        competenciaChave,
        vigenciaDe: new Date(Date.UTC(t.ano, 0, 1)),
        teto: t.teto,
        legislacao: t.legislacao,
      },
    });
  }

  for (const ano of Object.keys(FAIXAS_POR_ANO).map(Number)) {
    for (const m of FLAT_ALIQUOTAS) {
      await prisma.aliquota.upsert({
        where: { ano_modalidade: { ano, modalidade: m.modalidade } },
        update: { percentual: m.percentual, usaFaixas: false },
        create: { ano, modalidade: m.modalidade, percentual: m.percentual, usaFaixas: false },
      });
    }
    await prisma.aliquota.upsert({
      where: { ano_modalidade: { ano, modalidade: Modalidade.EMPREGADO_AGENTE_PUBLICO } },
      update: { percentual: 0, usaFaixas: true },
      create: { ano, modalidade: Modalidade.EMPREGADO_AGENTE_PUBLICO, percentual: 0, usaFaixas: true },
    });
    await prisma.faixaAgentePublico.deleteMany({ where: { ano } });
    for (const f of FAIXAS_POR_ANO[ano]) {
      await prisma.faixaAgentePublico.create({
        data: { ano, salarioDe: f.de, salarioAte: f.ate, aliquota: f.aliquota, taxaDeduzir: f.deduzir },
      });
    }
  }
}

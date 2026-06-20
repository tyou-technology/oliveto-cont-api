import { Modalidade } from '@prisma/client';
import { CompetenciaSemTetoException } from '@modules/calculator/exception/competencia-sem-teto.exception';
import { FaixaProgressiva } from '@modules/calculator/types/faixa-progressiva.type';
import { FaixaAno } from '@modules/calculator/types/faixa-ano.type';
import { TetoVigencia } from '@modules/calculator/types/teto-vigencia.type';

// Snapshot imutável das tabelas de referência (Teto/Faixa/Alíquota), carregado
// uma única vez por cálculo. Concentra os lookups em memória para eliminar o
// chatter de banco por competência. As alíquotas planas são canônicas no banco.
export class ReferenceSnapshot {
  constructor(
    private readonly tetos: TetoVigencia[], // ordenados desc por competenciaChave
    private readonly faixas: FaixaAno[],
    private readonly aliquotas: Map<string, number>,
  ) {}

  static chaveAliquota(ano: number, modalidade: Modalidade): string {
    return `${ano}|${modalidade}`;
  }

  // Há teto vigente para a competência? Competências anteriores ao primeiro teto
  // configurado (CNIS antigo, fora da janela analisável) ficam fora do cálculo.
  temTeto(competenciaChave: number): boolean {
    return this.tetos.some((t) => t.competenciaChave <= competenciaChave);
  }

  tetoVigente(competenciaChave: number): number {
    const teto = this.tetos.find((t) => t.competenciaChave <= competenciaChave);
    if (!teto) throw new CompetenciaSemTetoException();
    return teto.teto;
  }

  progressiva(base: number, ano: number): number {
    const faixa = this.faixaPara(base, ano);
    return base * faixa.aliquota - faixa.taxaDeduzir;
  }

  aliquotaFlat(modalidade: Modalidade, ano: number): number {
    return this.aliquotas.get(ReferenceSnapshot.chaveAliquota(ano, modalidade)) ?? 0;
  }

  private faixaPara(base: number, ano: number): FaixaProgressiva {
    const faixa = this.faixas.find(
      (f) => f.ano === ano && f.salarioDe <= base && f.salarioAte >= base,
    );
    if (!faixa) throw new CompetenciaSemTetoException();
    return faixa;
  }
}

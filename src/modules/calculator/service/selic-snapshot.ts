import { SELIC_FIXED_FINAL_PERCENT } from '@modules/calculator/constants/selic.constants';

// Snapshot imutável da série SELIC 4390 (% a.m.), carregado uma vez por cálculo.
// Acumula a SELIC do mês seguinte ao recolhimento (c+2) até r-1, somando +1%
// fixo no mês da restituição. Competências ausentes na janela são tratadas como
// 0 e registradas em `lacunas` para alerta posterior.
export class SelicSnapshot {
  private readonly lacunas = new Set<number>();

  constructor(private readonly taxas: Map<number, number>) {}

  static proximoMes(chave: number): number {
    const ano = Math.floor(chave / 100);
    const mes = chave % 100;
    return mes === 12 ? (ano + 1) * 100 + 1 : chave + 1;
  }

  acumulada(competenciaC: number, mesReferenciaR: number): number {
    // Competência cujo recolhimento (c+1) cai no mês de referência ou depois ainda
    // não rendeu SELIC — nem o +1% do mês da restituição se aplica (regra confirmada
    // na planilha-mestre da Oliveto: ex. comp. 09/2025 com referência 10/2025 = 0%).
    if (SelicSnapshot.proximoMes(competenciaC) >= mesReferenciaR) return 0;

    let chave = SelicSnapshot.proximoMes(SelicSnapshot.proximoMes(competenciaC));
    let soma = SELIC_FIXED_FINAL_PERCENT;
    while (chave < mesReferenciaR) {
      soma += this.taxaDoMes(chave);
      chave = SelicSnapshot.proximoMes(chave);
    }
    return soma;
  }

  lacunasDetectadas(): number[] {
    return [...this.lacunas].sort((a, b) => a - b);
  }

  private taxaDoMes(chave: number): number {
    const taxa = this.taxas.get(chave);
    if (taxa === undefined) {
      this.lacunas.add(chave);
      return 0;
    }
    return taxa;
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SelicRepository, SelicUpsert } from '@modules/calculator/repository/selic.repository';
import {
  SELIC_CRON_EXPRESSION,
  SELIC_FIXED_FINAL_PERCENT,
  SELIC_JANELA_ANOS,
  SELIC_SERIE_4390_URL,
} from '@modules/calculator/constants/selic.constants';

type Bcb4390Item = { data: string; valor: string };

@Injectable()
export class SelicService {
  private readonly logger = new Logger(SelicService.name);

  constructor(private readonly repository: SelicRepository) {}

  static proximoMes(chave: number): number {
    const ano = Math.floor(chave / 100);
    const mes = chave % 100;
    return mes === 12 ? (ano + 1) * 100 + 1 : chave + 1;
  }

  async selicMensal(competenciaChave: number): Promise<number> {
    const row = await this.repository.findByChave(competenciaChave);
    if (!row) {
      this.logger.warn(`Missing SELIC for competência ${competenciaChave}; using 0`);
      return 0;
    }
    return Number(row.taxaMensal);
  }

  async selicAcumulada(competenciaC: number, mesReferenciaR: number): Promise<number> {
    const inicio = SelicService.proximoMes(SelicService.proximoMes(competenciaC));
    const taxas = await this.repository.findMany(inicio, mesReferenciaR);
    const soma = taxas.reduce((acc, t) => acc + Number(t.taxaMensal), 0);
    return soma + SELIC_FIXED_FINAL_PERCENT;
  }

  async sincronizarSelic(dataInicial: string, dataFinal: string): Promise<number> {
    try {
      const url = `${SELIC_SERIE_4390_URL}&dataInicial=${dataInicial}&dataFinal=${dataFinal}`;
      const response = await globalThis.fetch(url);
      const items = (await response.json()) as Bcb4390Item[];
      const rows = items.map((item) => this.toSelicRow(item));
      return this.repository.upsertMany(rows);
    } catch (error) {
      this.logger.error('Failed to sync SELIC 4390; keeping last available data', error as Error);
      return 0;
    }
  }

  @Cron(SELIC_CRON_EXPRESSION)
  async sincronizarJanela(): Promise<number> {
    const hoje = new Date();
    const inicio = new Date(hoje.getFullYear() - SELIC_JANELA_ANOS, 0, 1);
    return this.sincronizarSelic(this.formatBR(inicio), this.formatBR(hoje));
  }

  private toSelicRow(item: Bcb4390Item): SelicUpsert {
    const [, mes, ano] = item.data.split('/').map(Number);
    return {
      competenciaChave: ano * 100 + mes,
      taxaMensal: parseFloat(item.valor.replace(',', '.')),
    };
  }

  private formatBR(date: Date): string {
    const dia = String(date.getDate()).padStart(2, '0');
    const mes = String(date.getMonth() + 1).padStart(2, '0');
    return `${dia}/${mes}/${date.getFullYear()}`;
  }
}

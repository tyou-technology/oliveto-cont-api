import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SelicRepository } from '@modules/calculator/repository/selic.repository';
import { SelicSnapshot } from '@modules/calculator/service/selic-snapshot';
import { BcbSelicClient } from '@modules/calculator/resource/client/bcb-selic.client';
import { Bcb4390Item } from '@modules/calculator/types/bcb-selic-item.type';
import { SelicUpsert } from '@modules/calculator/types/selic-upsert.type';
import {
  SELIC_CRON_EXPRESSION,
  SELIC_JANELA_ANOS,
} from '@modules/calculator/constants/selic.constants';

@Injectable()
export class SelicService {
  private readonly logger = new Logger(SelicService.name);

  constructor(
    private readonly repository: SelicRepository,
    private readonly bcbClient: BcbSelicClient,
  ) {}

  async carregarSnapshot(): Promise<SelicSnapshot> {
    const taxas = await this.repository.findAll();
    return new SelicSnapshot(new Map(taxas.map((t) => [t.competenciaChave, Number(t.taxaMensal)])));
  }

  async sincronizarSelic(dataInicial: string, dataFinal: string): Promise<number> {
    try {
      const items = await this.bcbClient.buscarSerie4390(dataInicial, dataFinal);
      return this.repository.upsertMany(items.map((item) => this.toSelicRow(item)));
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

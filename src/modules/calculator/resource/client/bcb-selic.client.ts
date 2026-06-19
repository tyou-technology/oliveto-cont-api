import { Injectable } from '@nestjs/common';
import { Bcb4390Item } from '@modules/calculator/types/bcb-selic-item.type';
import {
  SELIC_HTTP_TIMEOUT_MS,
  SELIC_SERIE_4390_URL,
} from '@modules/calculator/constants/selic.constants';

// Cliente da série 4390 (SELIC % a.m.) do Banco Central. Mantém a chamada HTTP
// fora da camada de domínio (SelicService) e impõe timeout.
@Injectable()
export class BcbSelicClient {
  async buscarSerie4390(dataInicial: string, dataFinal: string): Promise<Bcb4390Item[]> {
    const url = `${SELIC_SERIE_4390_URL}&dataInicial=${dataInicial}&dataFinal=${dataFinal}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), SELIC_HTTP_TIMEOUT_MS);
    try {
      const response = await globalThis.fetch(url, { signal: controller.signal });
      return (await response.json()) as Bcb4390Item[];
    } finally {
      clearTimeout(timeout);
    }
  }
}

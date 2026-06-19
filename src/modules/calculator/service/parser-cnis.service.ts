import { Injectable } from '@nestjs/common';
import { Modalidade } from '@prisma/client';
import { PDFParse } from 'pdf-parse';
import { RegistroCnis } from '@modules/calculator/types/registro-cnis.type';
import { FORMA_TO_MODALIDADE } from '@modules/calculator/constants/modalidade.constants';
import {
  CNIS_COL_CNPJ,
  CNIS_COL_FORMA_INICIO,
  CNIS_COL_SEQUENCIAL,
  COMPETENCIA_TOKEN_REGEX,
  INVISIBLE_CHARS_REGEX,
  REMUNERACAO_REGEX,
  SEQUENCIAL_CI,
} from '@modules/calculator/constants/parser.constants';

@Injectable()
export class ParserCnisService {
  async extrair(buffer: Buffer): Promise<RegistroCnis[]> {
    const parser = new PDFParse({ data: buffer });
    try {
      const { text } = await parser.getText();
      return this.extrairDeTexto(text);
    } finally {
      await parser.destroy();
    }
  }

  extrairDeTexto(text: string): RegistroCnis[] {
    return text
      .split('\n')
      .map((linha) => this.parseLinha(linha))
      .filter((registro): registro is RegistroCnis => registro !== null);
  }

  normalizarCnpj(raw: string): string {
    return raw.replace(/\D/g, '');
  }

  normalizarForma(raw: string): Modalidade {
    const chave = raw
      .replace(INVISIBLE_CHARS_REGEX, ' ')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ');
    return FORMA_TO_MODALIDADE[chave] ?? Modalidade.REVISAR;
  }

  private parseLinha(linha: string): RegistroCnis | null {
    const tokens = linha.replace(INVISIBLE_CHARS_REGEX, ' ').trim().split(/\s+/);
    if (tokens[CNIS_COL_SEQUENCIAL] !== SEQUENCIAL_CI) return null;

    const idxCompetencia = tokens.findIndex((t) => COMPETENCIA_TOKEN_REGEX.test(t));
    if (idxCompetencia < 0) return null;

    const modalidade = this.normalizarForma(
      tokens.slice(CNIS_COL_FORMA_INICIO, idxCompetencia).join(' '),
    );
    return {
      competencia: tokens[idxCompetencia],
      cnpj: this.normalizarCnpj(tokens[CNIS_COL_CNPJ] ?? ''),
      modalidade,
      remuneracao: this.parseRemuneracao(tokens.slice(idxCompetencia + 1)),
      revisarManualmente: modalidade === Modalidade.REVISAR,
    };
  }

  private parseRemuneracao(tokens: string[]): number {
    const valor = [...tokens].reverse().find((t) => REMUNERACAO_REGEX.test(t));
    if (!valor) return 0;
    return parseFloat(valor.replace(/\./g, '').replace(',', '.'));
  }
}

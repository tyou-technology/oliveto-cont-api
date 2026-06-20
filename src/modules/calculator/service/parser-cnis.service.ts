import { Injectable } from '@nestjs/common';
import { Modalidade } from '@prisma/client';
import { PDFParse } from 'pdf-parse';
import { RegistroCnis } from '@modules/calculator/types/registro-cnis.type';
import { FORMA_TO_MODALIDADE } from '@modules/calculator/constants/modalidade.constants';
import {
  CNPJ_PREFIX_REGEX,
  CNPJ_TOKEN_REGEX,
  COMPETENCIA_TOKEN_REGEX,
  INVISIBLE_CHARS_REGEX,
  REMUNERACAO_REGEX,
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
    if (!COMPETENCIA_TOKEN_REGEX.test(tokens[0] ?? '')) return null;
    if (!this.isCnpjToken(tokens[1] ?? '')) return null;

    const idxRemuneracao = tokens.findIndex((t) => REMUNERACAO_REGEX.test(t));
    if (idxRemuneracao < 0) return null;

    const forma = tokens.slice(this.fimDosCnpjs(tokens, idxRemuneracao) + 1, idxRemuneracao);
    const modalidade = this.normalizarForma(forma.join(' '));
    return {
      competencia: tokens[0],
      cnpj: this.cnpjDaLinha(tokens, idxRemuneracao),
      modalidade,
      remuneracao: this.parseRemuneracao(tokens[idxRemuneracao]),
      revisarManualmente: modalidade === Modalidade.REVISAR,
    };
  }

  private isCnpjToken(token: string): boolean {
    return CNPJ_TOKEN_REGEX.test(token) || CNPJ_PREFIX_REGEX.test(token);
  }

  // Identidade da fonte = CNPJ completo (Estabelecimento), garantindo contagem de
  // fontes consistente entre o formato antigo e o recente (raiz na 1ª coluna).
  private cnpjDaLinha(tokens: string[], idxRemuneracao: number): string {
    const completo = tokens.slice(0, idxRemuneracao).find((t) => CNPJ_TOKEN_REGEX.test(t));
    return this.normalizarCnpj(completo ?? tokens[1]);
  }

  private fimDosCnpjs(tokens: string[], idxRemuneracao: number): number {
    let ultimo = 1;
    for (let i = 2; i < idxRemuneracao; i++) {
      if (this.isCnpjToken(tokens[i])) ultimo = i;
    }
    return ultimo;
  }

  private parseRemuneracao(token: string): number {
    return parseFloat(token.replace(/\./g, '').replace(',', '.'));
  }
}

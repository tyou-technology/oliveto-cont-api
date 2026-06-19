import { Injectable } from '@nestjs/common';
import { Modalidade } from '@prisma/client';
import { ReferenceRepository } from '@modules/calculator/repository/reference.repository';
import { CompetenciaSemTetoException } from '@modules/calculator/exception/competencia-sem-teto.exception';
import { FaixaProgressiva } from '@modules/calculator/types/faixa-progressiva.type';

@Injectable()
export class ReferenceService {
  constructor(private readonly repository: ReferenceRepository) {}

  async consultaTeto(competenciaChave: number): Promise<number> {
    const teto = await this.repository.findTetoVigente(competenciaChave);
    if (!teto) throw new CompetenciaSemTetoException();
    return Number(teto.teto);
  }

  async faixaPara(base: number, ano: number): Promise<FaixaProgressiva> {
    const faixa = await this.repository.findFaixa(base, ano);
    if (!faixa) throw new CompetenciaSemTetoException();
    return {
      salarioDe: Number(faixa.salarioDe),
      salarioAte: Number(faixa.salarioAte),
      aliquota: Number(faixa.aliquota),
      taxaDeduzir: Number(faixa.taxaDeduzir),
    };
  }

  async progressiva(base: number, ano: number): Promise<number> {
    const faixa = await this.faixaPara(base, ano);
    return base * faixa.aliquota - faixa.taxaDeduzir;
  }

  async aliquotaFlat(modalidade: Modalidade, ano: number): Promise<number> {
    const aliquota = await this.repository.findAliquota(modalidade, ano);
    if (!aliquota) return 0;
    return Number(aliquota.percentual);
  }
}

import { Injectable } from '@nestjs/common';
import { Modalidade } from '@prisma/client';
import { ReferenceService } from '@modules/calculator/service/reference.service';
import { SelicService } from '@modules/calculator/service/selic.service';
import { RegistroCnis } from '@modules/calculator/types/registro-cnis.type';
import { CompetenciaDetalhe } from '@modules/calculator/types/competencia-detalhe.type';
import { CalculoResultado, ResumoAno } from '@modules/calculator/types/calculo-resultado.type';
import {
  ALIQUOTA_FLAT,
  COOP_RATE,
  MODALIDADES_COOP,
  MODALIDADES_NCOOP,
  NCOOP_RATE,
} from '@modules/calculator/constants/modalidade.constants';

type RemPorGrupo = { remEmp: number; remCoop: number; remNcoop: number };

@Injectable()
export class CalculoService {
  constructor(
    private readonly reference: ReferenceService,
    private readonly selic: SelicService,
  ) {}

  static cutoff(hoje: Date): number {
    return (hoje.getFullYear() - 5) * 100 + (hoje.getMonth() + 1);
  }

  recolhimentoMaximo(rem: RemPorGrupo, teto: number, ano: number, recEmp = 0): number {
    let saldo = teto;
    const empBase = Math.min(rem.remEmp, saldo);
    saldo -= empBase;
    const coopBase = Math.min(rem.remCoop, saldo);
    saldo -= coopBase;
    const ncoopBase = Math.min(rem.remNcoop, saldo);
    return recEmp + coopBase * COOP_RATE + ncoopBase * NCOOP_RATE;
  }

  async calcular(registros: RegistroCnis[], hoje: Date): Promise<CalculoResultado> {
    const cutoff = CalculoService.cutoff(hoje);
    const referencia = hoje.getFullYear() * 100 + (hoje.getMonth() + 1);
    const grupos = this.agruparPorCompetencia(registros);
    const detalhe: CompetenciaDetalhe[] = [];

    for (const chave of [...grupos.keys()].sort((a, b) => a - b)) {
      detalhe.push(await this.calcularCompetencia(chave, grupos.get(chave)!, cutoff, referencia));
    }

    return this.montarResultado(detalhe, registros);
  }

  private async calcularCompetencia(
    chave: number,
    regs: RegistroCnis[],
    cutoff: number,
    referencia: number,
  ): Promise<CompetenciaDetalhe> {
    const ano = Math.floor(chave / 100);
    const teto = await this.reference.consultaTeto(chave);
    const rem = this.somarRemuneracoes(regs);
    const inssPago = await this.somarInss(regs, teto, ano);
    const recEmp =
      rem.remEmp > 0 ? await this.reference.progressiva(Math.min(rem.remEmp, teto), ano) : 0;
    const recMaximo = this.recolhimentoMaximo(rem, teto, ano, recEmp);
    const excesso = Math.max(0, inssPago - recMaximo);
    const prescrito = chave < cutoff;
    const valorRestituir = !prescrito ? excesso : 0;
    const selicAcum = await this.selic.selicAcumulada(chave, referencia);
    const atualizado = valorRestituir * (1 + selicAcum / 100);

    return {
      competencia: regs[0].competencia,
      competenciaChave: chave,
      inssPago,
      recMaximo,
      excesso,
      prescrito,
      selicAcum,
      atualizado,
    };
  }

  private async somarInss(regs: RegistroCnis[], teto: number, ano: number): Promise<number> {
    let total = 0;
    for (const reg of regs) total += await this.inssDaFonte(reg, teto, ano);
    return total;
  }

  private async inssDaFonte(reg: RegistroCnis, teto: number, ano: number): Promise<number> {
    const base = Math.min(reg.remuneracao, teto);
    if (reg.modalidade === Modalidade.EMPREGADO_AGENTE_PUBLICO) {
      return this.reference.progressiva(base, ano);
    }
    return base * ALIQUOTA_FLAT[reg.modalidade];
  }

  private somarRemuneracoes(regs: RegistroCnis[]): RemPorGrupo {
    const rem: RemPorGrupo = { remEmp: 0, remCoop: 0, remNcoop: 0 };
    for (const reg of regs) {
      if (reg.modalidade === Modalidade.EMPREGADO_AGENTE_PUBLICO) rem.remEmp += reg.remuneracao;
      else if (MODALIDADES_COOP.includes(reg.modalidade)) rem.remCoop += reg.remuneracao;
      else if (MODALIDADES_NCOOP.includes(reg.modalidade)) rem.remNcoop += reg.remuneracao;
    }
    return rem;
  }

  private agruparPorCompetencia(registros: RegistroCnis[]): Map<number, RegistroCnis[]> {
    const grupos = new Map<number, RegistroCnis[]>();
    for (const reg of registros) {
      const chave = this.competenciaChave(reg.competencia);
      const lista = grupos.get(chave) ?? [];
      lista.push(reg);
      grupos.set(chave, lista);
    }
    return grupos;
  }

  private competenciaChave(competencia: string): number {
    const [mes, ano] = competencia.split('/').map(Number);
    return ano * 100 + mes;
  }

  // detalhe carrega valores brutos; agregados somam o bruto e só então arredondam (RNF11).
  private montarResultado(
    detalhe: CompetenciaDetalhe[],
    registros: RegistroCnis[],
  ): CalculoResultado {
    const creditaveis = detalhe.filter((d) => !d.prescrito && d.excesso > 0);
    return {
      totalPrincipal: this.round2(this.somar(creditaveis.map((d) => d.excesso))),
      totalAtualizadoSelic: this.round2(this.somar(detalhe.map((d) => d.atualizado))),
      totalPrescrito: this.round2(
        this.somar(detalhe.filter((d) => d.prescrito).map((d) => d.excesso)),
      ),
      competenciasComCredito: creditaveis.length,
      maiorExcessoMensal: this.round2(Math.max(0, ...creditaveis.map((d) => d.excesso))),
      periodoAnalisado: this.periodo(detalhe),
      modalidades: [...new Set(registros.map((r) => r.modalidade))],
      resumoPorAno: this.resumoPorAno(detalhe),
      detalhe: detalhe.map((d) => this.round(d)),
    };
  }

  private resumoPorAno(detalhe: CompetenciaDetalhe[]): ResumoAno[] {
    const porAno = new Map<number, ResumoAno>();
    for (const d of detalhe) {
      const ano = Math.floor(d.competenciaChave / 100);
      const resumo = porAno.get(ano) ?? { ano, valorAtualizado: 0, competencias: 0 };
      resumo.valorAtualizado += d.atualizado;
      if (!d.prescrito && d.excesso > 0) resumo.competencias += 1;
      porAno.set(ano, resumo);
    }
    return [...porAno.values()]
      .map((r) => ({ ...r, valorAtualizado: this.round2(r.valorAtualizado) }))
      .sort((a, b) => a.ano - b.ano);
  }

  private periodo(detalhe: CompetenciaDetalhe[]): { inicio: string; fim: string } {
    if (detalhe.length === 0) return { inicio: '', fim: '' };
    return { inicio: detalhe[0].competencia, fim: detalhe[detalhe.length - 1].competencia };
  }

  private somar(valores: number[]): number {
    return valores.reduce((acc, v) => acc + v, 0);
  }

  private round(d: CompetenciaDetalhe): CompetenciaDetalhe {
    return {
      ...d,
      inssPago: this.round2(d.inssPago),
      recMaximo: this.round2(d.recMaximo),
      excesso: this.round2(d.excesso),
      selicAcum: this.round2(d.selicAcum),
      atualizado: this.round2(d.atualizado),
    };
  }

  private round2(value: number): number {
    return Number(value.toFixed(2));
  }
}

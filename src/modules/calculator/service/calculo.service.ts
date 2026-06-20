import { Injectable, Logger } from '@nestjs/common';
import { Modalidade } from '@prisma/client';
import { ReferenceService } from '@modules/calculator/service/reference.service';
import { SelicService } from '@modules/calculator/service/selic.service';
import { ReferenceSnapshot } from '@modules/calculator/service/reference-snapshot';
import { SelicSnapshot } from '@modules/calculator/service/selic-snapshot';
import { RegistroCnis } from '@modules/calculator/types/registro-cnis.type';
import { CompetenciaDetalhe } from '@modules/calculator/types/competencia-detalhe.type';
import { CalculoResultado, ResumoAno } from '@modules/calculator/types/calculo-resultado.type';
import { RemPorGrupo } from '@modules/calculator/types/rem-por-grupo.type';
import { RecolhimentoMaximoInput } from '@modules/calculator/types/recolhimento-maximo-input.type';
import {
  MODALIDADES_COOP,
  MODALIDADES_NCOOP,
} from '@modules/calculator/constants/modalidade.constants';

@Injectable()
export class CalculoService {
  private readonly logger = new Logger(CalculoService.name);

  constructor(
    private readonly reference: ReferenceService,
    private readonly selic: SelicService,
  ) {}

  static cutoff(hoje: Date): number {
    return (hoje.getFullYear() - 5) * 100 + (hoje.getMonth() + 1);
  }

  recolhimentoMaximo(input: RecolhimentoMaximoInput): number {
    let saldo = input.teto;
    const empBase = Math.min(input.rem.remEmp, saldo);
    saldo -= empBase;
    const coopBase = Math.min(input.rem.remCoop, saldo);
    saldo -= coopBase;
    const ncoopBase = Math.min(input.rem.remNcoop, saldo);
    return input.recEmp + coopBase * input.coopRate + ncoopBase * input.ncoopRate;
  }

  async calcular(registros: RegistroCnis[], hoje: Date): Promise<CalculoResultado> {
    const [referencia, selic] = await Promise.all([
      this.reference.carregarSnapshot(),
      this.selic.carregarSnapshot(),
    ]);
    const detalhe = this.calcularDetalhe(registros, hoje, referencia, selic);
    this.avisarLacunasSelic(selic);
    return this.montarResultado(detalhe, registros);
  }

  private calcularDetalhe(
    registros: RegistroCnis[],
    hoje: Date,
    referencia: ReferenceSnapshot,
    selic: SelicSnapshot,
  ): CompetenciaDetalhe[] {
    const cutoff = CalculoService.cutoff(hoje);
    const mesReferencia = hoje.getFullYear() * 100 + (hoje.getMonth() + 1);
    const grupos = this.agruparPorCompetencia(registros);
    return [...grupos.keys()]
      .filter((chave) => referencia.temTeto(chave))
      .sort((a, b) => a - b)
      .map((chave) =>
        this.calcularCompetencia(
          grupos.get(chave)!,
          chave,
          cutoff,
          mesReferencia,
          referencia,
          selic,
        ),
      );
  }

  private calcularCompetencia(
    regs: RegistroCnis[],
    chave: number,
    cutoff: number,
    mesReferencia: number,
    referencia: ReferenceSnapshot,
    selic: SelicSnapshot,
  ): CompetenciaDetalhe {
    const ano = Math.floor(chave / 100);
    const teto = referencia.tetoVigente(chave);
    const inssPago = this.somarInss(regs, teto, ano, referencia);
    const recMaximo = this.recolhimentoMaximo(this.recolhimentoInput(regs, teto, ano, referencia));
    const excesso = Math.max(0, inssPago - recMaximo);
    const prescrito = chave < cutoff;
    const selicAcum = selic.acumulada(chave, mesReferencia);
    const atualizado = (prescrito ? 0 : excesso) * (1 + selicAcum / 100);

    return {
      competencia: regs[0].competencia,
      competenciaChave: chave,
      inssPago,
      recMaximo,
      excesso,
      prescrito,
      selicAcum,
      atualizado,
      revisarManualmente: regs.some((reg) => reg.revisarManualmente === true),
    };
  }

  private recolhimentoInput(
    regs: RegistroCnis[],
    teto: number,
    ano: number,
    referencia: ReferenceSnapshot,
  ): RecolhimentoMaximoInput {
    const rem = this.somarRemuneracoes(regs);
    const recEmp = rem.remEmp > 0 ? referencia.progressiva(Math.min(rem.remEmp, teto), ano) : 0;
    return {
      rem,
      teto,
      recEmp,
      coopRate: referencia.aliquotaFlat(Modalidade.COOPERADO, ano),
      ncoopRate: referencia.aliquotaFlat(Modalidade.NAO_COOPERADO, ano),
    };
  }

  private somarInss(
    regs: RegistroCnis[],
    teto: number,
    ano: number,
    referencia: ReferenceSnapshot,
  ): number {
    return regs.reduce((total, reg) => total + this.inssDaFonte(reg, teto, ano, referencia), 0);
  }

  private inssDaFonte(
    reg: RegistroCnis,
    teto: number,
    ano: number,
    referencia: ReferenceSnapshot,
  ): number {
    const base = Math.min(reg.remuneracao, teto);
    if (reg.modalidade === Modalidade.EMPREGADO_AGENTE_PUBLICO) {
      return referencia.progressiva(base, ano);
    }
    return base * referencia.aliquotaFlat(reg.modalidade, ano);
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

  private avisarLacunasSelic(selic: SelicSnapshot): void {
    const lacunas = selic.lacunasDetectadas();
    if (lacunas.length === 0) return;
    this.logger.warn(`Missing SELIC for competências [${lacunas.join(', ')}]; treated as 0`);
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
      fontesPagadorasCount: new Set(registros.map((r) => r.cnpj)).size,
      periodoAnalisado: this.periodo(detalhe),
      modalidades: [...new Set(registros.map((r) => r.modalidade))],
      revisarManualmente: detalhe.some((d) => d.revisarManualmente),
      resumoPorAno: this.resumoPorAno(detalhe),
      detalhe: detalhe.map((d) => this.arredondarDetalhe(d)),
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

  private arredondarDetalhe(d: CompetenciaDetalhe): CompetenciaDetalhe {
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

import { ReferenceSnapshot } from '@modules/calculator/service/reference-snapshot';
import { Modalidade } from '@prisma/client';

describe('ReferenceSnapshot', () => {
  const snapshot = new ReferenceSnapshot(
    [
      { competenciaChave: 202501, teto: 8157.41 },
      { competenciaChave: 202101, teto: 6433.57 },
    ],
    [{ ano: 2021, salarioDe: 3305.23, salarioAte: 6433.57, aliquota: 0.14, taxaDeduzir: 148.71 }],
    new Map([['2021|COOPERADO', 0.2]]),
  );

  it('tetoVigente_competenciaMeio2021_retornaTeto2021', () => {
    expect(snapshot.tetoVigente(202110)).toBe(6433.57);
  });

  it('tetoVigente_semVigencia_lancaCompetenciaSemTetoException', () => {
    expect(() => snapshot.tetoVigente(190001)).toThrow();
  });

  it('temTeto_competenciaAnteriorAoPrimeiroTeto_retornaFalse', () => {
    expect(snapshot.temTeto(202110)).toBe(true);
    expect(snapshot.temTeto(201806)).toBe(false);
  });

  it('progressiva_ultimaFaixa2021_aplicaMetodoDeducao', () => {
    // 6433.57 * 0.14 - 148.71 = 751.99
    expect(snapshot.progressiva(6433.57, 2021)).toBeCloseTo(751.99, 2);
  });

  it('aliquotaFlat_cooperado2021_retorna0_20', () => {
    expect(snapshot.aliquotaFlat(Modalidade.COOPERADO, 2021)).toBe(0.2);
  });

  it('aliquotaFlat_modalidadeAusente_retornaZero', () => {
    expect(snapshot.aliquotaFlat(Modalidade.RPPS, 2021)).toBe(0);
  });
});

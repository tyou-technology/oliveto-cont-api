import { SelicSnapshot } from '@modules/calculator/service/selic-snapshot';

describe('SelicSnapshot', () => {
  it('proximoMes_dezembro_viraJaneiroProximoAno', () => {
    expect(SelicSnapshot.proximoMes(202112)).toBe(202201);
    expect(SelicSnapshot.proximoMes(202105)).toBe(202106);
  });

  it('acumulada_somaJanelaC2AteRMenos1Mais1PorCento', () => {
    // competência 10/2021 -> início 12/2021; referência 02/2022 -> soma 12/2021 + 01/2022 + 1%
    const snapshot = new SelicSnapshot(
      new Map([
        [202112, 0.5],
        [202201, 0.5],
      ]),
    );
    expect(snapshot.acumulada(202110, 202202)).toBeCloseTo(2.0, 4);
  });

  it('acumulada_mesAusenteNaJanela_tratadoComoZeroERegistraLacuna', () => {
    const snapshot = new SelicSnapshot(new Map([[202112, 0.5]]));
    const acum = snapshot.acumulada(202110, 202202); // 01/2022 ausente
    expect(acum).toBeCloseTo(1.5, 4); // 0.5 + 0 + 1.0 fixo
    expect(snapshot.lacunasDetectadas()).toEqual([202201]);
  });
});

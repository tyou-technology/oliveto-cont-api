import { Injectable } from '@nestjs/common';
import { ReferenceRepository } from '@modules/calculator/repository/reference.repository';
import { ReferenceSnapshot } from '@modules/calculator/service/reference-snapshot';

@Injectable()
export class ReferenceService {
  constructor(private readonly repository: ReferenceRepository) {}

  async carregarSnapshot(): Promise<ReferenceSnapshot> {
    const [tetos, faixas, aliquotas] = await Promise.all([
      this.repository.findAllTetos(),
      this.repository.findAllFaixas(),
      this.repository.findAllAliquotas(),
    ]);

    return new ReferenceSnapshot(
      tetos.map((t) => ({ competenciaChave: t.competenciaChave, teto: Number(t.teto) })),
      faixas.map((f) => ({
        ano: f.ano,
        salarioDe: Number(f.salarioDe),
        salarioAte: Number(f.salarioAte),
        aliquota: Number(f.aliquota),
        taxaDeduzir: Number(f.taxaDeduzir),
      })),
      new Map(
        aliquotas.map((a) => [
          ReferenceSnapshot.chaveAliquota(a.ano, a.modalidade),
          Number(a.percentual),
        ]),
      ),
    );
  }
}

import { Injectable } from '@nestjs/common';
import { DarfResponse } from '@modules/tax-guides/dto/darf.response';
import { TaxGuideResponse } from '@modules/tax-guides/dto/tax-guide.response';
import { DarfEntity } from '@modules/tax-guides/entity/darf.entity';
import { TaxGuideEntity } from '@modules/tax-guides/entity/tax-guide.entity';
import { fromDbDate } from '@modules/tax-guides/utils/sao-paulo-date.util';

@Injectable()
export class TaxGuideMapper {
  toResponse(guide: TaxGuideEntity): TaxGuideResponse {
    return {
      id: guide.id,
      companyId: guide.companyId,
      type: guide.type,
      period: guide.period,
      darfId: guide.darfId,
      paymentDate: fromDbDate(guide.paymentDate),
      documentNumber: guide.documentNumber,
      dueDate: fromDbDate(guide.dueDate),
      payableUntil: fromDbDate(guide.payableUntil),
      amounts: guide.total && {
        principal: guide.principal.toNumber(),
        fine: guide.fine.toNumber(),
        interest: guide.interest.toNumber(),
        total: guide.total.toNumber(),
      },
      pixCode: guide.pixCode,
      notices: guide.notices,
      fileName: this.toFileName(guide),
      issuedAt: guide.issuedAt,
    };
  }

  toDarfResponse(darf: DarfEntity): DarfResponse {
    return {
      id: darf.id,
      description: darf.description,
      revenueCode: darf.revenueCode,
      revenueExtension: darf.revenueExtension,
      periodType: darf.periodType,
      period: darf.period,
      dueDate: fromDbDate(darf.dueDate),
      quota: darf.quota,
      principalAmount: darf.principalAmount.toNumber(),
      referenceNumber: darf.referenceNumber,
      createdAt: darf.createdAt,
    };
  }

  private toFileName({ type, period, paymentDate }: TaxGuideEntity): string {
    const name = type.toLowerCase().replace(/_/g, '-');
    return `${name}-${period ?? fromDbDate(paymentDate)}.pdf`;
  }
}

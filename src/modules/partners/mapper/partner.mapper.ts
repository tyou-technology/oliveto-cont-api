import { Inject, Injectable } from '@nestjs/common';
import { PARTNER_LOGO_STORAGE } from '@modules/partners/constants/partners.constants';
import { PartnerEntity } from '@modules/partners/entity/partner.entity';
import { PartnerResponse } from '@modules/partners/dto/partner.response';
import { PublicPartnerResponse } from '@modules/partners/dto/public-partner.response';
import { PartnerLogoStorage } from '@modules/partners/types/partner-logo-storage.type';

@Injectable()
export class PartnerMapper {
  constructor(@Inject(PARTNER_LOGO_STORAGE) private readonly storage: PartnerLogoStorage) {}

  toPublicResponse(partner: PartnerEntity): PublicPartnerResponse {
    return {
      id: partner.id,
      name: partner.name,
      logoUrl: this.storage.publicUrl(partner.logoKey),
      linkUrl: partner.linkUrl,
    };
  }

  toResponse(partner: PartnerEntity): PartnerResponse {
    return {
      ...this.toPublicResponse(partner),
      displayOrder: partner.displayOrder,
      isActive: partner.isActive,
      createdAt: partner.createdAt,
      updatedAt: partner.updatedAt,
    };
  }
}

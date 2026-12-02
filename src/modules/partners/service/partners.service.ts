import { Inject, Injectable } from '@nestjs/common';
import { stripHtml } from '@common/utils/sanitize.util';
import {
  PARTNER_ERROR_MESSAGES,
  PARTNER_LOGO_STORAGE,
} from '@modules/partners/constants/partners.constants';
import { CreatePartnerRequest } from '@modules/partners/dto/create-partner.request';
import { UpdatePartnerRequest } from '@modules/partners/dto/update-partner.request';
import { PartnerResponse } from '@modules/partners/dto/partner.response';
import { PublicPartnerResponse } from '@modules/partners/dto/public-partner.response';
import { InvalidPartnerLogoException } from '@modules/partners/exception/invalid-partner-logo.exception';
import { PartnerMapper } from '@modules/partners/mapper/partner.mapper';
import { PartnerLogoProcessor } from '@modules/partners/processor/partner-logo.processor';
import { PartnersRepository } from '@modules/partners/repository/partners.repository';
import { PartnerLogoStorage } from '@modules/partners/types/partner-logo-storage.type';
import { PartnerWriteData } from '@modules/partners/types/partner-write-data.type';
import { PartnerLogoValidator } from '@modules/partners/validation/partner-logo.validator';
import { REVALIDATION_TAGS } from '@modules/revalidation/constants/revalidation.constants';
import { FrontRevalidationClient } from '@modules/revalidation/resource/client/front-revalidation.client';

@Injectable()
export class PartnersService {
  constructor(
    private readonly repository: PartnersRepository,
    private readonly mapper: PartnerMapper,
    private readonly logoValidator: PartnerLogoValidator,
    private readonly logoProcessor: PartnerLogoProcessor,
    @Inject(PARTNER_LOGO_STORAGE) private readonly logoStorage: PartnerLogoStorage,
    private readonly revalidation: FrontRevalidationClient,
  ) {}

  async findActive(): Promise<PublicPartnerResponse[]> {
    const partners = await this.repository.findActive();
    return partners.map((partner) => this.mapper.toPublicResponse(partner));
  }

  async findAll(): Promise<PartnerResponse[]> {
    const partners = await this.repository.findAll();
    return partners.map((partner) => this.mapper.toResponse(partner));
  }

  async findById(id: string): Promise<PartnerResponse> {
    return this.mapper.toResponse(await this.repository.findById(id));
  }

  async create(dto: CreatePartnerRequest, logo?: Express.Multer.File): Promise<PartnerResponse> {
    if (!logo) throw new InvalidPartnerLogoException(PARTNER_ERROR_MESSAGES.LOGO_REQUIRED);

    const logoKey = await this.storeLogo(logo);
    const partner = await this.withLogoRollback(logoKey, () =>
      this.repository.create({
        name: this.cleanName(dto.name),
        linkUrl: dto.linkUrl.trim(),
        displayOrder: dto.displayOrder,
        isActive: dto.isActive,
        logoKey,
      }),
    );

    this.revalidation.revalidate(REVALIDATION_TAGS.PARTNERS);
    return this.mapper.toResponse(partner);
  }

  async update(
    id: string,
    dto: UpdatePartnerRequest,
    logo?: Express.Multer.File,
  ): Promise<PartnerResponse> {
    const current = await this.repository.findById(id);
    const newLogoKey = logo ? await this.storeLogo(logo) : undefined;
    const data: PartnerWriteData = { ...this.toWriteData(dto), logoKey: newLogoKey };

    const partner = await this.withLogoRollback(newLogoKey, () => this.repository.update(id, data));

    // Only drop the previous file once the new key is committed.
    if (newLogoKey) await this.logoStorage.remove(current.logoKey);

    this.revalidation.revalidate(REVALIDATION_TAGS.PARTNERS);
    return this.mapper.toResponse(partner);
  }

  async delete(id: string): Promise<void> {
    const deleted = await this.repository.delete(id);
    await this.logoStorage.remove(deleted.logoKey);
    this.revalidation.revalidate(REVALIDATION_TAGS.PARTNERS);
  }

  private async storeLogo(logo: Express.Multer.File): Promise<string> {
    await this.logoValidator.validate(logo);
    const normalized = await this.logoProcessor.normalize(logo.buffer);
    return this.logoStorage.save(normalized);
  }

  /** Removes a freshly stored logo if the DB write fails, so no orphan files remain. */
  private async withLogoRollback<T>(
    logoKey: string | undefined,
    write: () => Promise<T>,
  ): Promise<T> {
    try {
      return await write();
    } catch (err) {
      if (logoKey) await this.logoStorage.remove(logoKey);
      throw err;
    }
  }

  private toWriteData(dto: UpdatePartnerRequest): PartnerWriteData {
    return {
      name: dto.name === undefined ? undefined : this.cleanName(dto.name),
      linkUrl: dto.linkUrl?.trim(),
      displayOrder: dto.displayOrder,
      isActive: dto.isActive,
    };
  }

  private cleanName(name: string): string {
    return stripHtml(name).trim();
  }
}

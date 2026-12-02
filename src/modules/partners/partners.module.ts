import { Module } from '@nestjs/common';
import { PrismaModule } from '@modules/prisma/prisma.module';
import { RevalidationModule } from '@modules/revalidation/revalidation.module';
import { PARTNER_LOGO_STORAGE } from '@modules/partners/constants/partners.constants';
import { PartnersController } from '@modules/partners/resource/partners.controller';
import { PartnersService } from '@modules/partners/service/partners.service';
import { PartnersRepository } from '@modules/partners/repository/partners.repository';
import { PartnerMapper } from '@modules/partners/mapper/partner.mapper';
import { PartnerLogoValidator } from '@modules/partners/validation/partner-logo.validator';
import { PartnerLogoProcessor } from '@modules/partners/processor/partner-logo.processor';
import { LocalPartnerLogoStorage } from '@modules/partners/storage/local-partner-logo-storage.service';

@Module({
  imports: [PrismaModule, RevalidationModule],
  controllers: [PartnersController],
  providers: [
    PartnersService,
    PartnersRepository,
    PartnerMapper,
    PartnerLogoValidator,
    PartnerLogoProcessor,
    { provide: PARTNER_LOGO_STORAGE, useClass: LocalPartnerLogoStorage },
  ],
})
export class PartnersModule {}

import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CompaniesModule } from '@modules/companies/companies.module';
import { SERPRO_MODES } from '@modules/tax-guides/constants/serpro.constants';
import { SERPRO_GATEWAY } from '@modules/tax-guides/constants/tax-guides.constants';
import { TaxGuideMapper } from '@modules/tax-guides/mapper/tax-guide.mapper';
import { DarfsRepository } from '@modules/tax-guides/repository/darfs.repository';
import { TaxGuidesRepository } from '@modules/tax-guides/repository/tax-guides.repository';
import { SandboxSerproGateway } from '@modules/tax-guides/resource/client/sandbox-serpro.gateway';
import { SerproHttp } from '@modules/tax-guides/resource/client/serpro-http';
import { SerproClient } from '@modules/tax-guides/resource/client/serpro.client';
import { DarfsController } from '@modules/tax-guides/resource/darfs.controller';
import { TaxGuidesController } from '@modules/tax-guides/resource/tax-guides.controller';
import { DarfsService } from '@modules/tax-guides/service/darfs.service';
import { TaxGuidesService } from '@modules/tax-guides/service/tax-guides.service';
import { SerproGateway } from '@modules/tax-guides/types/serpro.type';

const createGateway = (config: ConfigService, http: SerproHttp): SerproGateway | null => {
  switch (config.get<string>('SERPRO_MODE')) {
    case SERPRO_MODES.PRODUCTION:
      return new SerproClient(config, http);
    case SERPRO_MODES.SANDBOX:
      return new SandboxSerproGateway();
    default:
      return null;
  }
};

@Module({
  imports: [CompaniesModule],
  controllers: [TaxGuidesController, DarfsController],
  providers: [
    TaxGuidesService,
    DarfsService,
    TaxGuidesRepository,
    DarfsRepository,
    TaxGuideMapper,
    SerproHttp,
    { provide: SERPRO_GATEWAY, inject: [ConfigService, SerproHttp], useFactory: createGateway },
  ],
})
export class TaxGuidesModule {}

import { Module } from '@nestjs/common';
import { CompanyMapper } from '@modules/companies/mapper/company.mapper';
import { CompaniesRepository } from '@modules/companies/repository/companies.repository';
import { CompaniesController } from '@modules/companies/resource/companies.controller';
import { CompaniesService } from '@modules/companies/service/companies.service';

@Module({
  controllers: [CompaniesController],
  providers: [CompaniesService, CompaniesRepository, CompanyMapper],
  exports: [CompaniesService],
})
export class CompaniesModule {}

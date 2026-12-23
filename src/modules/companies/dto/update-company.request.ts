import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateCompanyRequest } from '@modules/companies/dto/create-company.request';

export class UpdateCompanyRequest extends PartialType(OmitType(CreateCompanyRequest, ['cnpj'])) {}

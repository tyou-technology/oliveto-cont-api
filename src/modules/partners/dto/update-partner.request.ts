import { PartialType } from '@nestjs/swagger';
import { CreatePartnerRequest } from '@modules/partners/dto/create-partner.request';

export class UpdatePartnerRequest extends PartialType(CreatePartnerRequest) {}

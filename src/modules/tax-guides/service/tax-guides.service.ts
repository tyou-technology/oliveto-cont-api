import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SERPRO_MODES,
  SERPRO_NOT_CONFIGURED,
} from '@modules/tax-guides/constants/tax-guides.constants';
import { GenerateGuidesRequest } from '@modules/tax-guides/dto/generate-guides.request';
import { GuideResultResponse } from '@modules/tax-guides/dto/guide-result.response';
import { toGuideError, toGuideResult } from '@modules/tax-guides/mapper/serpro-reply.mapper';
import { toSerproRequest } from '@modules/tax-guides/mapper/serpro-request.mapper';
import { sandboxReply } from '@modules/tax-guides/resource/client/sandbox-reply';
import { SerproClient } from '@modules/tax-guides/resource/client/serpro.client';
import { GuideType } from '@modules/tax-guides/types/guide-type.type';
import { SerproReply, SerproRequest } from '@modules/tax-guides/types/serpro.type';

const SAO_PAULO_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });

@Injectable()
export class TaxGuidesService {
  private readonly logger = new Logger(TaxGuidesService.name);

  constructor(
    private readonly client: SerproClient,
    private readonly config: ConfigService,
  ) {}

  async generate(dto: GenerateGuidesRequest): Promise<GuideResultResponse[]> {
    if (this.mode() === SERPRO_MODES.DISABLED)
      throw new ServiceUnavailableException(SERPRO_NOT_CONFIGURED);
    const types = dto.types ?? this.allTypes(dto);
    return Promise.all(types.map((type) => this.generateOne(type, dto)));
  }

  private allTypes({ darf }: GenerateGuidesRequest): GuideType[] {
    const types: GuideType[] = ['DAS_MEI', 'DAS_SIMPLES', 'DCTFWEB'];
    return darf ? [...types, 'DARF'] : types;
  }

  /** Never rejects, so one document cannot take the others down. */
  private async generateOne(
    type: GuideType,
    dto: GenerateGuidesRequest,
  ): Promise<GuideResultResponse> {
    const today = SAO_PAULO_DAY.format(Date.now());
    const name = type.toLowerCase().replace(/_/g, '-');
    try {
      const reply = await this.emit(toSerproRequest(type, dto, today));
      const result = toGuideResult(type, reply, `${name}-${dto.cnpj}-${dto.period}.pdf`);
      // Serpro does not echo the due date of a DARF: it is the one that was typed.
      if (type === 'DARF' && result.document) result.document.dueDate = dto.darf.dueDate;
      return result;
    } catch (err) {
      this.logger.error(`Serpro call failed for ${type}: ${(err as Error).message}`);
      return { type, status: 'FAILED', error: toGuideError('PROVIDER_ERROR') };
    }
  }

  private async emit(request: SerproRequest): Promise<SerproReply> {
    return this.mode() === SERPRO_MODES.SANDBOX ? sandboxReply(request) : this.client.emit(request);
  }

  private mode(): string {
    return this.config.get<string>('SERPRO_MODE') ?? SERPRO_MODES.DISABLED;
  }
}

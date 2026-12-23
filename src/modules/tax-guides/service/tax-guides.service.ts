import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaginationMeta } from '@common/dto/api-response.dto';
import { JwtPayload } from '@common/types/jwt-payload.type';
import { CompaniesService } from '@modules/companies/service/companies.service';
import { FAILURE_INTERNAL } from '@modules/tax-guides/constants/tax-guide-errors.constants';
import {
  DEFAULT_DAILY_LIMIT,
  PENDING_EXPIRES_MS,
  REUSE_WINDOW_MS,
  SERPRO_GATEWAY,
} from '@modules/tax-guides/constants/tax-guides.constants';
import { GuideQueryRequest } from '@modules/tax-guides/dto/guide-query.request';
import { IssueGuideRequest } from '@modules/tax-guides/dto/issue-guide.request';
import { TaxGuideResponse } from '@modules/tax-guides/dto/tax-guide.response';
import { TaxGuideEntity } from '@modules/tax-guides/entity/tax-guide.entity';
import { TaxGuideException } from '@modules/tax-guides/exception/tax-guide.exception';
import { toIssuedDocument } from '@modules/tax-guides/mapper/serpro-reply.mapper';
import { toSerproRequest } from '@modules/tax-guides/mapper/serpro-request.mapper';
import { TaxGuideMapper } from '@modules/tax-guides/mapper/tax-guide.mapper';
import { assertIssuable } from '@modules/tax-guides/policy/issue-guide.policy';
import { TaxGuidesRepository } from '@modules/tax-guides/repository/tax-guides.repository';
import { DarfsService } from '@modules/tax-guides/service/darfs.service';
import { GuideOrder } from '@modules/tax-guides/types/guide-order.type';
import { IssuedDocument } from '@modules/tax-guides/types/issued-document.type';
import { SerproGateway } from '@modules/tax-guides/types/serpro.type';
import { GuideKey } from '@modules/tax-guides/types/tax-guide-data.type';
import {
  startOfSaoPauloDay,
  toDbDate,
  toSaoPauloDate,
} from '@modules/tax-guides/utils/sao-paulo-date.util';

@Injectable()
export class TaxGuidesService {
  private readonly logger = new Logger(TaxGuidesService.name);
  private readonly dailyLimit: number;

  constructor(
    private readonly companies: CompaniesService,
    private readonly darfs: DarfsService,
    private readonly repository: TaxGuidesRepository,
    private readonly mapper: TaxGuideMapper,
    @Inject(SERPRO_GATEWAY) private readonly gateway: SerproGateway | null,
    config: ConfigService,
  ) {
    this.dailyLimit = config.get<number>('TAX_GUIDE_DAILY_LIMIT') ?? DEFAULT_DAILY_LIMIT;
  }

  async issue(
    actor: JwtPayload,
    companyId: string,
    dto: IssueGuideRequest,
  ): Promise<TaxGuideResponse> {
    const company = await this.companies.findAccessible(actor, companyId);
    const today = toSaoPauloDate(new Date());
    assertIssuable(dto, company.enabledGuides, today);
    const order: GuideOrder = {
      type: dto.type,
      cnpj: company.cnpj,
      period: dto.period ?? null,
      paymentDate: dto.paymentDate ?? null,
      darf: dto.darfId ? await this.darfs.findForIssue(companyId, dto.darfId) : null,
    };
    if (!this.gateway) throw new TaxGuideException('GUIDE_PROVIDER_UNAVAILABLE');

    const key: GuideKey = {
      companyId,
      type: order.type,
      period: order.period,
      darfId: dto.darfId ?? null,
      paymentDate: toDbDate(order.paymentDate),
    };
    await this.repository.releaseInterrupted(companyId, new Date(Date.now() - PENDING_EXPIRES_MS));
    const pendingId = await this.repository.openPending(key, actor.id);
    // From here on this request is the only one issuing for the company.
    return this.mapper.toResponse(await this.issuePending(pendingId, key, order, today));
  }

  async list(
    actor: JwtPayload,
    companyId: string,
    { page = 1, limit = 10, type, period }: GuideQueryRequest,
  ): Promise<{ data: TaxGuideResponse[]; meta: PaginationMeta }> {
    await this.companies.findAccessible(actor, companyId);
    const filter = { companyId, type, period };
    const { guides, total } = await this.repository.findIssuedPage(
      filter,
      (page - 1) * limit,
      limit,
    );
    return {
      data: guides.map((guide) => this.mapper.toResponse(guide)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(actor: JwtPayload, companyId: string, guideId: string): Promise<TaxGuideResponse> {
    await this.companies.findAccessible(actor, companyId);
    return this.mapper.toResponse(await this.repository.findIssued(companyId, guideId));
  }

  async findPdf(
    actor: JwtPayload,
    companyId: string,
    guideId: string,
  ): Promise<{ fileName: string; pdf: Buffer }> {
    await this.companies.findAccessible(actor, companyId);
    const { guide, pdf } = await this.repository.findPdf(companyId, guideId);
    return { fileName: this.mapper.toResponse(guide).fileName, pdf };
  }

  private async issuePending(
    pendingId: string,
    key: GuideKey,
    order: GuideOrder,
    today: string,
  ): Promise<TaxGuideEntity> {
    try {
      const startOfDay = startOfSaoPauloDay(today);
      const reuseSince = new Date(Math.max(startOfDay.getTime(), Date.now() - REUSE_WINDOW_MS));
      const reusable = await this.repository.findIssuedSince(key, reuseSince);
      if (reusable) {
        await this.repository.discard(pendingId);
        return reusable;
      }
      // Counts this attempt too, hence ">".
      const attempts = await this.repository.countSince(key.companyId, startOfDay);
      if (attempts > this.dailyLimit) throw new TaxGuideException('DAILY_LIMIT_REACHED');

      const document = await this.requestDocument(order, today);
      return await this.repository.markIssued(pendingId, this.toIssuedData(document, order));
    } catch (err) {
      await this.recordFailure(pendingId, err);
      throw err;
    }
  }

  private async requestDocument(order: GuideOrder, today: string): Promise<IssuedDocument> {
    const reply = await this.gateway.emit(toSerproRequest(order, today)).catch((err) => {
      if (err instanceof TaxGuideException) throw err;
      // Network or certificate failure: the reason is for us, not for the client.
      this.logger.error(`Serpro call failed: ${(err as Error).message}`);
      throw new TaxGuideException('GUIDE_PROVIDER_ERROR');
    });
    return toIssuedDocument(order.type, reply);
  }

  private toIssuedData(
    { amounts, dueDate, payableUntil, ...document }: IssuedDocument,
    order: GuideOrder,
  ) {
    return {
      ...document,
      ...amounts,
      dueDate: toDbDate(dueDate ?? order.darf?.dueDate),
      payableUntil: toDbDate(payableUntil),
    };
  }

  /** Never hides the original error; if this fails, the lock still expires by itself. */
  private async recordFailure(pendingId: string, err: unknown): Promise<void> {
    const isKnown = err instanceof TaxGuideException;
    const code = isKnown ? err.code : FAILURE_INTERNAL;
    try {
      await this.repository.markFailed(pendingId, code, isKnown ? err.providerCodes : []);
    } catch (recordErr) {
      this.logger.error(`Could not record guide failure: ${(recordErr as Error).message}`);
    }
  }
}

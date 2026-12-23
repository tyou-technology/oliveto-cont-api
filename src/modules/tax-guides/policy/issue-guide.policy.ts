import { GuideType } from '@prisma/client';
import { TaxGuideErrorCode } from '@modules/tax-guides/constants/tax-guide-errors.constants';
import { THIRTEENTH_SALARY } from '@modules/tax-guides/constants/tax-guides.constants';
import { IssueGuideRequest } from '@modules/tax-guides/dto/issue-guide.request';
import { TaxGuideException } from '@modules/tax-guides/exception/tax-guide.exception';
import { isWeekend } from '@modules/tax-guides/utils/sao-paulo-date.util';

const YEAR_LENGTH = 4;
const MONTH_LENGTH = 7;

const ensure = (condition: boolean, code: TaxGuideErrorCode): void => {
  if (!condition) throw new TaxGuideException(code);
};

const isPeriodAllowed = ({ type, period }: IssueGuideRequest, today: string): boolean => {
  if (type === GuideType.DARF) return !period;
  if (!period) return false;
  if (!period.endsWith(`-${THIRTEENTH_SALARY}`)) return period <= today.slice(0, MONTH_LENGTH);
  const year = period.slice(0, YEAR_LENGTH);
  return type === GuideType.DCTFWEB && year <= today.slice(0, YEAR_LENGTH);
};

const isPaymentDateAllowed = ({ type, paymentDate }: IssueGuideRequest, today: string): boolean => {
  if (!paymentDate) return type !== GuideType.DARF;
  if (paymentDate < today) return false;
  if (type === GuideType.DARF) return !isWeekend(paymentDate);
  if (type !== GuideType.DCTFWEB) return true;
  const isCurrentMonth = paymentDate.slice(0, MONTH_LENGTH) === today.slice(0, MONTH_LENGTH);
  return isCurrentMonth && !isWeekend(paymentDate);
};

/** Refuses what Serpro would refuse anyway, before a call that may be billed. */
export const assertIssuable = (
  dto: IssueGuideRequest,
  enabledGuides: GuideType[],
  today: string,
): void => {
  ensure(enabledGuides.includes(dto.type), 'GUIDE_NOT_ENABLED');
  ensure(Boolean(dto.darfId) === (dto.type === GuideType.DARF), 'INVALID_DARF_REFERENCE');
  ensure(isPeriodAllowed(dto, today), 'INVALID_PERIOD');
  ensure(isPaymentDateAllowed(dto, today), 'INVALID_PAYMENT_DATE');
};

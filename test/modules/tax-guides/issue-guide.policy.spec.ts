import { GuideType } from '@prisma/client';
import { assertIssuable } from '@modules/tax-guides/policy/issue-guide.policy';
import { IssueGuideRequest } from '@modules/tax-guides/dto/issue-guide.request';
import { toSaoPauloDate } from '@modules/tax-guides/utils/sao-paulo-date.util';

const ALL = Object.values(GuideType);
const TODAY = '2026-12-23'; // Wednesday

const codeOf = (dto: IssueGuideRequest, enabled: GuideType[] = ALL): string | null => {
  try {
    assertIssuable(dto, enabled, TODAY);
    return null;
  } catch (err) {
    return err.code;
  }
};

describe('issue guide policy', () => {
  it.each<[string, IssueGuideRequest]>([
    ['current month', { type: 'DAS_MEI', period: '2026-12' }],
    ['payment today', { type: 'DAS_MEI', period: '2026-10', paymentDate: TODAY }],
    ['MEI on a weekend', { type: 'DAS_MEI', period: '2026-10', paymentDate: '2026-12-26' }],
    ['13th salary', { type: 'DCTFWEB', period: '2026-13' }],
    [
      'last weekday of the month',
      { type: 'DCTFWEB', period: '2026-11', paymentDate: '2026-12-31' },
    ],
    ['DARF next month', { type: 'DARF', darfId: 'd1', paymentDate: '2027-01-04' }],
  ])('accepts %s', (_name, dto) => {
    expect(codeOf(dto)).toBeNull();
  });

  it('refuses a type that is not enabled', () => {
    expect(codeOf({ type: 'DAS_MEI', period: '2026-10' }, ['DARF'])).toBe('GUIDE_NOT_ENABLED');
  });

  it.each<[string, IssueGuideRequest]>([
    ['missing', { type: 'DAS_SIMPLES' }],
    ['next month', { type: 'DAS_MEI', period: '2027-01' }],
    ['13th salary outside DCTFWeb', { type: 'DAS_MEI', period: '2025-13' }],
    ['13th salary of next year', { type: 'DCTFWEB', period: '2027-13' }],
    ['sent for DARF', { type: 'DARF', darfId: 'd1', period: '2026-10', paymentDate: TODAY }],
  ])('refuses a period that is %s', (_name, dto) => {
    expect(codeOf(dto)).toBe('INVALID_PERIOD');
  });

  it.each<[string, IssueGuideRequest]>([
    ['yesterday', { type: 'DAS_MEI', period: '2026-10', paymentDate: '2026-12-22' }],
    ['missing for DARF', { type: 'DARF', darfId: 'd1' }],
    ['DARF on a Saturday', { type: 'DARF', darfId: 'd1', paymentDate: '2026-12-26' }],
    ['DCTFWeb on a Sunday', { type: 'DCTFWEB', period: '2026-11', paymentDate: '2026-12-27' }],
    ['DCTFWeb next month', { type: 'DCTFWEB', period: '2026-11', paymentDate: '2027-01-04' }],
  ])('refuses a payment date: %s', (_name, dto) => {
    expect(codeOf(dto)).toBe('INVALID_PAYMENT_DATE');
  });

  it('requires darfId for DARF and refuses it elsewhere', () => {
    expect(codeOf({ type: 'DARF', paymentDate: TODAY })).toBe('INVALID_DARF_REFERENCE');
    expect(codeOf({ type: 'DAS_MEI', period: '2026-10', darfId: 'd1' })).toBe(
      'INVALID_DARF_REFERENCE',
    );
  });

  it('uses the São Paulo day, not UTC', () => {
    expect(toSaoPauloDate(new Date('2026-12-24T02:59:00Z'))).toBe('2026-12-23');
    expect(toSaoPauloDate(new Date('2026-12-24T03:00:00Z'))).toBe('2026-12-24');
  });
});

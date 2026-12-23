import { registerDecorator, ValidationArguments } from 'class-validator';
import { DARF_MESSAGES, DARF_PERIODS } from '@modules/tax-guides/constants/tax-guides.constants';

export const MatchesPeriodType = () => (target: object, propertyName: string) =>
  registerDecorator({
    name: 'matchesPeriodType',
    target: target.constructor,
    propertyName,
    options: { message: DARF_MESSAGES.PERIOD_FORMAT },
    validator: {
      validate: (value: unknown, args: ValidationArguments) => {
        const { periodType } = args.object as { periodType?: string };
        return typeof value === 'string' && Boolean(DARF_PERIODS[periodType]?.pattern.test(value));
      },
    },
  });

export const ExclusiveWithQuota = () => (target: object, propertyName: string) =>
  registerDecorator({
    name: 'exclusiveWithQuota',
    target: target.constructor,
    propertyName,
    options: { message: DARF_MESSAGES.DUE_DATE_OR_QUOTA },
    validator: {
      validate: (value: unknown, args: ValidationArguments) => {
        const { quota } = args.object as { quota?: number };
        return (value ?? null) === null ? (quota ?? null) !== null : (quota ?? null) === null;
      },
    },
  });

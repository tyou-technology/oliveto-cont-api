import { registerDecorator } from 'class-validator';
import { COMPANY_ERROR_MESSAGES } from '@modules/companies/constants/companies.constants';

// Since July 2026 the first 12 positions may hold letters; the check digits stay numeric.
const CNPJ_PATTERN = /^[0-9A-Z]{12}\d{2}$/;
const REPEATED_PATTERN = /^(.)\1+$/;
const FIRST_DIGIT_POSITION = 12;
const ASCII_ZERO = 48;
const MODULUS = 11;
const MAX_WEIGHT = 9;
const MIN_WEIGHT = 2;

const checkDigit = (base: string): number => {
  let weight = MIN_WEIGHT;
  let sum = 0;
  for (const char of [...base].reverse()) {
    sum += (char.charCodeAt(0) - ASCII_ZERO) * weight;
    weight = weight === MAX_WEIGHT ? MIN_WEIGHT : weight + 1;
  }
  const rest = sum % MODULUS;
  return rest < 2 ? 0 : MODULUS - rest;
};

export const normalizeCnpj = (value: string): string =>
  value.replace(/[.\-/\s]/g, '').toUpperCase();

export const isValidCnpj = (value: unknown): boolean => {
  if (typeof value !== 'string' || !CNPJ_PATTERN.test(value)) return false;
  if (REPEATED_PATTERN.test(value)) return false;
  const base = value.slice(0, FIRST_DIGIT_POSITION);
  const first = checkDigit(base);
  return value.endsWith(`${first}${checkDigit(`${base}${first}`)}`);
};

export const IsCnpj = () => (target: object, propertyName: string) =>
  registerDecorator({
    name: 'isCnpj',
    target: target.constructor,
    propertyName,
    options: { message: COMPANY_ERROR_MESSAGES.INVALID_CNPJ },
    validator: { validate: isValidCnpj },
  });

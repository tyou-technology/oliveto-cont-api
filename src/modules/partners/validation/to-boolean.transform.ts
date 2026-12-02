import { TransformFnParams } from 'class-transformer';

const TRUE_VALUES = ['true', '1'];
const FALSE_VALUES = ['false', '0'];

/**
 * Multipart fields arrive as strings and the global pipe's implicit conversion
 * would turn "false" into `true`. Reads the raw value from `obj` and passes
 * unknown values through unchanged so `@IsBoolean()` rejects them.
 */
export function toBoolean({ obj, key }: TransformFnParams): unknown {
  const raw: unknown = obj[key];
  if (typeof raw !== 'string') return raw;
  const normalized = raw.trim().toLowerCase();
  if (TRUE_VALUES.includes(normalized)) return true;
  if (FALSE_VALUES.includes(normalized)) return false;
  return raw;
}

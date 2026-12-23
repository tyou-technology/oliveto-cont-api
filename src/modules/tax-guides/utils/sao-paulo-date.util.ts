// Brazil dropped daylight saving time in 2019, so the offset is fixed.
const SAO_PAULO_OFFSET = '-03:00';
const FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const WEEKEND = [0, 6];

/** Calendar day in São Paulo, as YYYY-MM-DD. */
export const toSaoPauloDate = (instant: Date): string => FORMATTER.format(instant);

export const startOfSaoPauloDay = (date: string): Date =>
  new Date(`${date}T00:00:00${SAO_PAULO_OFFSET}`);

export const isWeekend = (date: string): boolean =>
  WEEKEND.includes(new Date(`${date}T00:00:00Z`).getUTCDay());

/** YYYY-MM-DD to and from the UTC midnight Prisma uses for DATE columns. */
export const toDbDate = (date: string | null | undefined): Date | null =>
  date ? new Date(`${date}T00:00:00Z`) : null;

export const fromDbDate = (date: Date | null): string | null =>
  date ? date.toISOString().slice(0, 10) : null;

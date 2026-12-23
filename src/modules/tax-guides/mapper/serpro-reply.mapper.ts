import { HttpStatus } from '@nestjs/common';
import {
  GUIDE_ERROR_MESSAGES,
  SERPRO_CODES,
} from '@modules/tax-guides/constants/tax-guides.constants';
import {
  GuideAmountsResponse,
  GuideDocumentResponse,
  GuideErrorResponse,
  GuideResultResponse,
} from '@modules/tax-guides/dto/guide-result.response';
import { GuideType } from '@modules/tax-guides/types/guide-type.type';
import { SerproReply } from '@modules/tax-guides/types/serpro.type';

type Fields = Record<string, unknown>;
type DocumentFields = Omit<GuideDocumentResponse, 'fileName' | 'pdfBase64' | 'notices'> & {
  pdf: unknown;
};
interface SerproMessage {
  code: string;
  text: string;
}

const PDF_SIGNATURE_BASE64 = Buffer.from('%PDF-1').toString('base64');

const asFields = (value: unknown): Fields =>
  value !== null && typeof value === 'object' ? (value as Fields) : {};

/** Serpro returns some objects either bare or inside a one-item list. */
const firstOf = (value: unknown): Fields => asFields(Array.isArray(value) ? value[0] : value);

const asText = (value: unknown): string | null => (value ? String(value) : null);

/** Takes both 20261230 and 2026-12-30T00:00:00. */
const asDate = (value: unknown): string | null => {
  const match = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(String(value ?? ''));
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
};

/** All four numbers or nothing: a partial breakdown would mislead the user. */
const asAmounts = (values: unknown[]): GuideAmountsResponse | null => {
  const numbers = values.map((value) => parseFloat(String(value)));
  if (!numbers.every(Number.isFinite)) return null;
  const [principal, fine, interest, total] = numbers;
  return { principal, fine, interest, total };
};

const readDas = (data: unknown): DocumentFields => {
  const das = firstOf(data);
  // MEI answers "detalhamento", Simples answers "detalhamentoDas".
  const detail = firstOf(das.detalhamento ?? das.detalhamentoDas);
  const { principal, multa, juros, total } = asFields(detail.valores);
  return {
    pdf: das.pdf,
    documentNumber: asText(detail.numeroDocumento),
    dueDate: asDate(detail.dataVencimento),
    payableUntil: asDate(detail.dataLimiteAcolhimento),
    amounts: asAmounts([principal, multa, juros, total]),
    pixCode: null,
  };
};

const readDctfWeb = (data: unknown): DocumentFields => ({
  pdf: asFields(data).PDFByteArrayBase64,
  documentNumber: null,
  dueDate: null,
  payableUntil: null,
  amounts: null,
  pixCode: null,
});

const readDarf = (data: unknown): DocumentFields => {
  const darf = asFields(data);
  const values = asFields(darf.consolidado);
  return {
    pdf: darf.darf,
    documentNumber: asText(darf.numeroDocumento),
    dueDate: null,
    payableUntil: asDate(values.dataValidadeCalculo),
    amounts: asAmounts([
      values.valorPrincipalMoedaCorrente,
      values.valorMultaMora,
      values.valorJuros,
      values.valorTotalConsolidado,
    ]),
    pixCode: asText(darf.qrCode),
  };
};

const READERS: Record<GuideType, (data: unknown) => DocumentFields> = {
  DAS_MEI: readDas,
  DAS_SIMPLES: readDas,
  DCTFWEB: readDctfWeb,
  DARF: readDarf,
};

const readMessages = ({ mensagens }: Fields): SerproMessage[] =>
  (Array.isArray(mensagens) ? mensagens : [])
    .map(asFields)
    .map(({ codigo, texto }) => ({
      code: String(codigo ?? '').replace(/[[\]]/g, ''),
      text: String(texto ?? ''),
    }))
    .filter(({ code }) => !SERPRO_CODES.SUCCESS.test(code));

/** `dados` is JSON inside a string; on a refusal it may be empty or missing. */
const readData = ({ dados }: Fields): unknown => {
  try {
    return JSON.parse(String(dados));
  } catch {
    return null;
  }
};

const textsOf = (messages: SerproMessage[], pattern: RegExp): string[] =>
  messages.filter(({ code, text }) => pattern.test(code) && text).map(({ text }) => text);

export const toGuideError = (code: keyof typeof GUIDE_ERROR_MESSAGES): GuideErrorResponse => ({
  code,
  message: GUIDE_ERROR_MESSAGES[code],
});

/** Only a refusal passes Serpro's text on; the rest may describe our own setup. */
const readError = (messages: SerproMessage[], httpStatus: number): GuideErrorResponse => {
  if (messages.some(({ code }) => SERPRO_CODES.AUTHORIZATION_MISSING.test(code)))
    return toGuideError('AUTHORIZATION_MISSING');
  const reasons = textsOf(messages, SERPRO_CODES.REFUSAL);
  if (reasons.length > 0) return { code: 'REFUSED', message: reasons.join(' ') };
  return toGuideError(
    httpStatus === HttpStatus.GATEWAY_TIMEOUT ? 'PROVIDER_TIMEOUT' : 'PROVIDER_ERROR',
  );
};

/**
 * A guide exists only if there is a PDF. Serpro answers HTTP 200 to many
 * refusals, so the status alone says nothing.
 */
export const toGuideResult = (
  type: GuideType,
  { httpStatus, body }: SerproReply,
  fileName: string,
): GuideResultResponse => {
  const reply = asFields(body);
  const messages = readMessages(reply);
  const { pdf, ...fields } = READERS[type](readData(reply));
  if (typeof pdf !== 'string' || !pdf.startsWith(PDF_SIGNATURE_BASE64))
    return { type, status: 'FAILED', error: readError(messages, httpStatus) };
  const notices = textsOf(messages, SERPRO_CODES.NOTICE);
  return { type, status: 'ISSUED', document: { fileName, pdfBase64: pdf, ...fields, notices } };
};

import { HttpStatus } from '@nestjs/common';
import { GuideType } from '@prisma/client';
import {
  SERPRO_GENERIC_REFUSAL,
  SERPRO_NOTICES,
  SERPRO_REFUSALS,
  SICALC_DATE_REFUSAL,
  SICALC_REFUSAL_CODE,
} from '@modules/tax-guides/constants/serpro.constants';
import { TaxGuideErrorCode } from '@modules/tax-guides/constants/tax-guide-errors.constants';
import { TaxGuideException } from '@modules/tax-guides/exception/tax-guide.exception';
import { GuideAmounts, IssuedDocument } from '@modules/tax-guides/types/issued-document.type';
import { SerproReply } from '@modules/tax-guides/types/serpro.type';

type Fields = Record<string, unknown>;
type DocumentFields = Omit<IssuedDocument, 'pdf' | 'notices' | 'providerCodes'> & { pdf: unknown };
interface SerproMessage {
  code: string;
  text: string;
}

const PDF_SIGNATURE = '%PDF-';

const asFields = (value: unknown): Fields =>
  value !== null && typeof value === 'object' ? (value as Fields) : {};

/** Serpro returns some objects either bare or inside a one-item list. */
const firstOf = (value: unknown): Fields => asFields(Array.isArray(value) ? value[0] : value);

const asText = (value: unknown): string | null => (value ? String(value) : null);

const asDate = (value: unknown): string | null => {
  const match = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(String(value ?? ''));
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
};

/** All four numbers or nothing: a partial breakdown would mislead the client. */
const asAmounts = (values: Record<keyof GuideAmounts, unknown>): GuideAmounts | null => {
  const parse = (value: unknown) => (value === null || value === '' ? NaN : Number(value));
  const amounts: GuideAmounts = {
    principal: parse(values.principal),
    fine: parse(values.fine),
    interest: parse(values.interest),
    total: parse(values.total),
  };
  return Object.values(amounts).every(Number.isFinite) ? amounts : null;
};

const readMessages = (body: Fields): SerproMessage[] => {
  if (!Array.isArray(body.mensagens)) return [];
  return body.mensagens.map(asFields).map(({ codigo, texto }) => ({
    code: String(codigo ?? '').replace(/[[\]]/g, ''),
    text: String(texto ?? ''),
  }));
};

/** `dados` is JSON inside a string; on a refusal it may be empty or missing. */
const readData = (body: Fields): unknown => {
  if (typeof body.dados !== 'string') return body.dados;
  try {
    return JSON.parse(body.dados);
  } catch {
    return null;
  }
};

const readDas = (data: unknown): DocumentFields => {
  const das = firstOf(data);
  // MEI answers "detalhamento", Simples answers "detalhamentoDas".
  const detail = firstOf(das.detalhamento ?? das.detalhamentoDas);
  const values = asFields(detail.valores);
  return {
    pdf: das.pdf,
    documentNumber: asText(detail.numeroDocumento),
    dueDate: asDate(detail.dataVencimento),
    payableUntil: asDate(detail.dataLimiteAcolhimento),
    amounts: asAmounts({
      principal: values.principal,
      fine: values.multa,
      interest: values.juros,
      total: values.total,
    }),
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
    amounts: asAmounts({
      principal: values.valorPrincipalMoedaCorrente,
      fine: values.valorMultaMora,
      interest: values.valorJuros,
      total: values.valorTotalConsolidado,
    }),
    pixCode: asText(darf.qrCode),
  };
};

const READERS: Record<GuideType, (data: unknown) => DocumentFields> = {
  DAS_MEI: readDas,
  DAS_SIMPLES: readDas,
  DCTFWEB: readDctfWeb,
  DARF: readDarf,
};

const decodePdf = (value: unknown): Buffer | null => {
  if (typeof value !== 'string') return null;
  const pdf = Buffer.from(value, 'base64');
  return pdf.subarray(0, PDF_SIGNATURE.length).toString('latin1') === PDF_SIGNATURE ? pdf : null;
};

const refusalFrom = (messages: SerproMessage[]): TaxGuideErrorCode | null => {
  const isDateRefusal = messages.some(
    ({ code, text }) => code === SICALC_REFUSAL_CODE && SICALC_DATE_REFUSAL.test(text),
  );
  if (isDateRefusal) return 'PAYMENT_DATE_REJECTED';
  const known = SERPRO_REFUSALS.find(([, endings]) =>
    messages.some(({ code }) => endings.some((ending) => code.endsWith(ending))),
  );
  if (known) return known[0];
  return messages.some(({ code }) => SERPRO_GENERIC_REFUSAL.test(code)) ? 'GUIDE_REJECTED' : null;
};

const failureFrom = (httpStatus: number): TaxGuideErrorCode => {
  switch (httpStatus) {
    case HttpStatus.GATEWAY_TIMEOUT:
      return 'GUIDE_PROVIDER_TIMEOUT';
    case HttpStatus.SERVICE_UNAVAILABLE:
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'GUIDE_PROVIDER_UNAVAILABLE';
    default:
      return 'GUIDE_PROVIDER_ERROR';
  }
};

/**
 * A guide exists only if there is a PDF. Serpro answers HTTP 200 to many
 * refusals, so the status alone says nothing.
 */
export const toIssuedDocument = (type: GuideType, reply: SerproReply): IssuedDocument => {
  const body = asFields(reply.body);
  const messages = readMessages(body);
  const providerCodes = messages.map(({ code }) => code);
  const fields = READERS[type](readData(body));
  const pdf = decodePdf(fields.pdf);
  if (!pdf) {
    const code = refusalFrom(messages) ?? failureFrom(reply.httpStatus);
    throw new TaxGuideException(code, providerCodes);
  }
  const notices = SERPRO_NOTICES.filter(([, ending]) =>
    providerCodes.some((code) => code.endsWith(ending)),
  ).map(([notice]) => notice);
  return { ...fields, pdf, notices, providerCodes };
};

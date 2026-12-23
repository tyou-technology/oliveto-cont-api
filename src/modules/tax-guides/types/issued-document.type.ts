export type GuideNotice =
  | 'PARTIAL_ACTIVE_DEBT'
  | 'AUTOMATIC_DEBIT'
  | 'INSTALLMENT_PLAN'
  | 'ACCUMULATED_AMOUNTS';

export interface GuideAmounts {
  principal: number;
  fine: number;
  interest: number;
  total: number;
}

/** What Serpro returned, already in our terms. Dates are YYYY-MM-DD. */
export interface IssuedDocument {
  pdf: Buffer;
  documentNumber: string | null;
  dueDate: string | null;
  payableUntil: string | null;
  amounts: GuideAmounts | null;
  pixCode: string | null;
  notices: GuideNotice[];
  providerCodes: string[];
}

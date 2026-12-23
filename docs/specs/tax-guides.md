# Tax guides: spec and frontend contract (v1)

A logged-in user types a CNPJ, picks one document or all of them, and gets the guides. Recalculating
an overdue guide is the same request with a `paymentDate`. Nothing is stored.

Guides come from Serpro's [Integra Contador](https://apicenter.estaleiro.serpro.gov.br/documentacao/api-integra-contador/pt/).

## Request

`POST /api/tax-guides` with `Authorization: Bearer <accessToken>`

```ts
interface GenerateGuides {
  cnpj: string;          // with or without punctuation
  period: string;        // 'YYYY-MM'
  types?: GuideType[];   // leave out for all documents
  paymentDate?: string;  // 'YYYY-MM-DD', to recalculate for that day
  darf?: {               // needed for DARF, since a CNPJ alone does not identify one
    revenueCode: string;       // '0561'
    revenueExtension: string;  // '07'
    dueDate: string;           // 'YYYY-MM-DD'
    amount: number;            // reais, original value
  };
}
type GuideType = 'DAS_MEI' | 'DAS_SIMPLES' | 'DCTFWEB' | 'DARF';
```

"All" means `DAS_MEI`, `DAS_SIMPLES` and `DCTFWEB`, plus `DARF` when `darf` is sent.

## Response

`200`, with one result per document. One failing does not affect the others, and with "all" some
failures are normal: a company is either MEI or Simples, never both.

```ts
interface Response { data: GuideResult[]; _links: object }

type GuideResult =
  | { type: GuideType; status: 'ISSUED'; document: GuideDocument }
  | { type: GuideType; status: 'FAILED'; error: { code: GuideErrorCode; message: string } };

interface GuideDocument {
  fileName: string;
  pdfBase64: string;
  documentNumber: string | null;
  dueDate: string | null;       // 'YYYY-MM-DD'
  payableUntil: string | null;
  amounts: { principal: number; fine: number; interest: number; total: number } | null;
  pixCode: string | null;       // DARF only, when Serpro sends it
  notices: string[];            // Portuguese; show them next to the guide
}

type GuideErrorCode =
  | 'REFUSED'                // Receita refused, e.g. already paid or declaration not sent
  | 'AUTHORIZATION_MISSING'  // no procuração in e-CAC for this company
  | 'PROVIDER_ERROR'         // Serpro failed
  | 'PROVIDER_TIMEOUT';      // no answer in time
```

`error.message` is in Portuguese and ready to show. DCTFWeb returns only the PDF, so its other fields are `null`.

| Status | When |
|---|---|
| 400 | Invalid field, or `DARF` asked for without `darf` |
| 401 | Not logged in |
| 429 | More than 10 requests in a minute from the same IP |
| 503 | Serpro is not configured |

Serpro may take 30 seconds. Show progress, disable the button and use a client timeout of at least 100 seconds.

## Acceptance criteria

1. WHEN `types` is left out, THE SYSTEM SHALL request every document listed under "all".
2. WHEN one document fails, THE SYSTEM SHALL still return the others.
3. WHEN a guide is refused, THE SYSTEM SHALL return Receita's reason; WHEN Serpro itself fails, a generic message.
4. WHEN the CNPJ or a field is invalid, THE SYSTEM SHALL answer 400 without calling Serpro.
5. WHEN Serpro answers 401, THE SYSTEM SHALL authenticate again and retry once.
6. THE SYSTEM SHALL refuse to start with `SERPRO_MODE=sandbox` and `NODE_ENV=production`.

## Without credentials

`SERPRO_MODE=sandbox` returns fake guides without calling Serpro. Period `2020-01` returns a refusal.

## Going live

1. Set `SERPRO_MODE=production` and the `SERPRO_*` variables of `.env.example`.
2. Certificate: `base64 -w0 certificate.pfx`. If the log shows `Unsupported PKCS12 PFX data`, convert it first
   and delete `temp.pem` afterwards, since it holds the private key:

   ```bash
   openssl pkcs12 -legacy -in certificate.pfx -nodes -out temp.pem
   openssl pkcs12 -export -in temp.pem -out certificate-new.pfx
   ```

## Known limits

- **Any logged-in user can ask for any CNPJ.** Serpro only checks that the contractor holds a procuração, and checks nothing for DAS MEI and DARF.
- Every request is a new call to Serpro, which may be billed.
- DARF covers monthly periods with a due date. No quarterly DARF, quotas or 13th salary yet.
- Not run with real credentials yet: authentication and refusals follow the documentation. Serpro's trial API only returns successes.

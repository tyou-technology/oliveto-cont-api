# Tax guides: spec and frontend contract (v1)

Clients generate and recalculate federal tax guides from the client area. Guides are issued by
Serpro's [Integra Contador](https://apicenter.estaleiro.serpro.gov.br/documentacao/api-integra-contador/pt/).

**Status:** built against the public documentation and Serpro's public trial API. Not yet run with
real credentials. See [Not verified yet](#not-verified-yet).

## 1. Domain

| `type` | Guide | Serpro service | Needs |
|---|---|---|---|
| `DAS_MEI` | DAS of a MEI | `PGMEI/GERARDASPDF21` | `period` |
| `DAS_SIMPLES` | DAS of Simples Nacional | `PGDASD/GERARDAS12` | `period`, declaration already transmitted |
| `DCTFWEB` | Payroll INSS (DCTFWeb) | `DCTFWEB/GERARGUIA31` | `period`, declaration active |
| `DARF` | Any other federal DARF | `SICALC/CONSOLIDARGERARDARF51` | `darfId`, `paymentDate` |

- A **company** is a client's CNPJ. Admins register it, choose its `enabledGuides` and link users to it.
- A **DARF** is registered by the accounting team (revenue code, amount, due date). The client only
  picks the payment date. A DARF cannot be edited, only removed and registered again, so an issued
  guide always matches the data it came from.
- **Recalculating is issuing again with a new `paymentDate`.** Serpro computes fine and interest.
  Every issue is a new guide in the history; old ones are never changed.

### Acceptance criteria

Access
- A1. WHEN a user who is not linked to a company requests anything under it, THE SYSTEM SHALL answer 404, the same as for a company that does not exist.
- A2. WHEN an ADMIN or above requests any company, THE SYSTEM SHALL allow it.
- A3. THE SYSTEM SHALL take the CNPJ from the stored company, never from an issue request.
- A4. WHEN a guide or DARF belongs to another company, THE SYSTEM SHALL answer 404.

Issuing
- B1. WHEN the request is valid, THE SYSTEM SHALL call the matching Serpro service, store the guide with its PDF, and return 201.
- B2. WHEN `type` is not in `enabledGuides`, THE SYSTEM SHALL answer 422 `GUIDE_NOT_ENABLED` without calling Serpro.
- B3. WHEN the period or payment date breaks a rule in section 3, THE SYSTEM SHALL answer 400 without calling Serpro.
- B4. WHEN an identical request was issued in the last 60 minutes of the same day, THE SYSTEM SHALL return that guide without calling Serpro (each call is billed).
- B5. WHILE a guide is being issued for a company, THE SYSTEM SHALL answer 409 `GUIDE_IN_PROGRESS` to another issue request for it, including truly concurrent ones.
- B6. WHEN a company reaches `TAX_GUIDE_DAILY_LIMIT` attempts in a day, THE SYSTEM SHALL answer 429 `DAILY_LIMIT_REACHED`.
- B7. WHEN Serpro refuses, fails or times out, THE SYSTEM SHALL return the mapped code from section 4, never Serpro's own text, and allow a new attempt.
- B8. IF the process dies while issuing, THEN THE SYSTEM SHALL release the company after 3 minutes.
- B9. WHEN `SERPRO_MODE` is `disabled`, THE SYSTEM SHALL answer 503 `GUIDE_PROVIDER_UNAVAILABLE`.
- B10. THE SYSTEM SHALL refuse to start with `SERPRO_MODE=sandbox` and `NODE_ENV=production`.

Serpro session
- C1. THE SYSTEM SHALL authenticate with the e-CNPJ over mTLS and reuse the tokens until shortly before they expire.
- C2. WHEN Serpro answers 401, THE SYSTEM SHALL authenticate again and retry once.

## 2. Endpoints

Base path `/api`. All need `Authorization: Bearer <accessToken>`. Success bodies are
`{ data, meta?, _links }`. As everywhere in this API, each endpoint accepts 10 requests per minute per IP.

### Client area (any logged-in user, own companies only)

| Method and path | Purpose | Success |
|---|---|---|
| `GET /companies/mine` | Companies linked to the user | 200 `Company[]` |
| `GET /companies/:companyId/darfs` | DARFs available to issue | 200 `Darf[]` |
| `POST /companies/:companyId/tax-guides` | Generate or recalculate | 201 `TaxGuide` |
| `GET /companies/:companyId/tax-guides` | History, newest first. Query: `page`, `limit` (max 100), `type`, `period` | 200 `TaxGuide[]` + `meta` |
| `GET /companies/:companyId/tax-guides/:guideId` | One guide | 200 `TaxGuide` |
| `GET /companies/:companyId/tax-guides/:guideId/pdf` | The PDF, `application/pdf` | 200 binary |

### Admin panel (`ADMIN` or above)

| Method and path | Body | Success |
|---|---|---|
| `GET /companies` | query `page`, `limit` | 200 `CompanyDetail[]` + `meta` |
| `POST /companies` | `{ cnpj, name, enabledGuides }` | 201 `CompanyDetail` |
| `GET /companies/:companyId` | | 200 `CompanyDetail` |
| `PATCH /companies/:companyId` | `{ name?, enabledGuides? }` | 200 `CompanyDetail` |
| `PUT /companies/:companyId/members/:userId` | | 204 |
| `DELETE /companies/:companyId/members/:userId` | | 204 |
| `POST /companies/:companyId/darfs` | `CreateDarf` | 201 `Darf` |
| `DELETE /companies/:companyId/darfs/:darfId` | | 204 |

`cnpj` is accepted with or without punctuation, numeric or alphanumeric, and always returned as 14 characters.

### Types

```ts
type GuideType = 'DAS_MEI' | 'DAS_SIMPLES' | 'DCTFWEB' | 'DARF';

interface Company { id: string; cnpj: string; name: string; enabledGuides: GuideType[] }
interface CompanyDetail extends Company {
  members: { id: string; name: string; email: string }[];
  createdAt: string; updatedAt: string;
}

interface IssueGuide {
  type: GuideType;
  period?: string;       // 'YYYY-MM'; 'YYYY-13' = 13th salary (DCTFWEB only). Not allowed for DARF
  darfId?: string;       // required for DARF, not allowed otherwise
  paymentDate?: string;  // 'YYYY-MM-DD'. Required for DARF
}

interface TaxGuide {
  id: string; companyId: string; type: GuideType;
  period: string | null;         // null for DARF
  darfId: string | null;
  paymentDate: string | null;    // the date that was asked for
  documentNumber: string | null;
  dueDate: string | null;        // original due date
  payableUntil: string | null;   // last day this document can be paid
  amounts: { principal: number; fine: number; interest: number; total: number } | null; // reais
  pixCode: string | null;
  notices: GuideNotice[];        // the guide is valid, but show these to the client
  fileName: string;              // suggested name for the download
  issuedAt: string;              // ISO 8601, UTC
}
type GuideNotice = 'PARTIAL_ACTIVE_DEBT' | 'AUTOMATIC_DEBIT' | 'INSTALLMENT_PLAN' | 'ACCUMULATED_AMOUNTS';

interface CreateDarf {
  description: string;           // what the client sees, 2 to 120 characters
  revenueCode: string;           // '0190'
  revenueExtension: string;      // '01'
  periodType: 'ANNUAL' | 'QUARTERLY' | 'MONTHLY' | 'FORTNIGHTLY' | 'TEN_DAY' | 'WEEKLY' | 'DAILY';
  period: string;                // Sicalc format: '2026' | '04/2026' | '12/2026' | '01/12/2026' | ...
  dueDate?: string;              // exactly one of dueDate and quota
  quota?: number;
  principalAmount: number;       // reais, at most 2 decimals
  referenceNumber?: string;
}
interface Darf extends CreateDarf { id: string; dueDate: string | null; quota: number | null; referenceNumber: string | null; createdAt: string }
```

**`amounts`, `dueDate`, `payableUntil` and `documentNumber` are always `null` for `DCTFWEB`:** Serpro
returns only the PDF. The screen must work without them. `documentNumber` and `pixCode` may be null for `DARF`.

### Example

```http
POST /api/companies/6c1f.../tax-guides
{ "type": "DAS_MEI", "period": "2026-10", "paymentDate": "2026-12-30" }
```
```json
{
  "data": {
    "id": "0b9e...", "companyId": "6c1f...", "type": "DAS_MEI", "period": "2026-10", "darfId": null,
    "paymentDate": "2026-12-30", "documentNumber": "07202600000000000", "dueDate": "2026-11-20",
    "payableUntil": "2026-12-30",
    "amounts": { "principal": 80.9, "fine": 10.68, "interest": 1.62, "total": 93.2 },
    "pixCode": null, "notices": [], "fileName": "das-mei-2026-10.pdf",
    "issuedAt": "2026-12-23T13:00:00.000Z"
  },
  "_links": {
    "self": { "href": "/companies/6c1f.../tax-guides/0b9e...", "method": "GET" },
    "pdf": { "href": "/companies/6c1f.../tax-guides/0b9e.../pdf", "method": "GET" },
    "collection": { "href": "/companies/6c1f.../tax-guides", "method": "GET" }
  }
}
```

### Notes for the frontend

- Issuing is synchronous and Serpro may take 30 seconds. Show progress, disable the button, and use a client timeout of **at least 100 seconds**.
- If the connection drops, reload the history before trying again: the guide may have been issued.
- The PDF needs the `Authorization` header, so a plain link does not work. Use `fetch`, then a blob URL.
- Call the API from the browser. If it goes through the Next.js server, every client shares one IP and one rate limit.
- "Recalcular" on a history row: send the same `type` and `period` (or `darfId`) with a new `paymentDate`.

## 3. Date rules checked before calling Serpro

"Today" is always the date in São Paulo.

- `period` cannot be in the future.
- `paymentDate` cannot be in the past.
- `DCTFWEB`: `paymentDate` must be a weekday in the current month.
- `DARF`: `paymentDate` must be a weekday.
- Holidays are not checked here. Serpro refuses them: `PAYMENT_DATE_REJECTED`.
- Without `paymentDate`, Serpro uses its default (due date, or today when overdue).

## 4. Errors

```json
{ "error": { "statusCode": 422, "code": "DECLARATION_NOT_FOUND", "message": "...", "path": "...", "timestamp": "..." } }
```

Decide on `code`, not on `message`. `message` is English, for developers, and is a list of strings
when field validation fails (`BAD_REQUEST`).

| Status | `code` | Meaning | Suggested text |
|---|---|---|---|
| 400 | `BAD_REQUEST` | Invalid field | (fix the form) |
| 400 | `INVALID_PERIOD` | Missing, future or not allowed for the type | Período inválido. |
| 400 | `INVALID_PAYMENT_DATE` | Breaks a rule in section 3 | Escolha outra data de pagamento. |
| 400 | `INVALID_DARF_REFERENCE` | `darfId` missing, or sent for another type | (frontend bug) |
| 401 | `UNAUTHORIZED` | Token missing or expired | (refresh the session) |
| 403 | `FORBIDDEN` | Admin route called by a non-admin | (hide the screen) |
| 404 | `NOT_FOUND` | Company, guide or DARF not found, or not yours | Não encontrado. |
| 409 | `CNPJ_ALREADY_REGISTERED` | Admin registering a repeated CNPJ | Empresa já cadastrada. |
| 409 | `GUIDE_IN_PROGRESS` | Another guide is being issued for the company | Já estamos gerando uma guia. Aguarde. |
| 422 | `GUIDE_NOT_ENABLED` | Type not enabled for the company | Guia não disponível para esta empresa. |
| 422 | `DECLARATION_NOT_FOUND` | Declaration not transmitted or not active | Declaração ainda não enviada. |
| 422 | `ANNUAL_DECLARATION_PENDING` | MEI has to deliver the yearly DASN first | Declaração anual do MEI pendente. |
| 422 | `ALREADY_PAID` | The period is already paid | Este período já foi pago. |
| 422 | `NOTHING_TO_PAY` | No debt, or below the R$ 10 minimum | Não há valor a pagar neste período. |
| 422 | `ACTIVE_DEBT` | Debt was sent to Dívida Ativa | Débito em dívida ativa. Fale com a contabilidade. |
| 422 | `IN_INSTALLMENT_PLAN` | Period is in an instalment plan | Período incluído em parcelamento. |
| 422 | `NOT_ELIGIBLE` | Company is not MEI, or is closed, in that period | Empresa não enquadrada neste período. |
| 422 | `PAYMENT_DATE_REJECTED` | Serpro refused the date | Escolha outra data de pagamento. |
| 422 | `AUTHORIZATION_MISSING` | No e-CAC procuração for this service | Falta autorização no e-CAC. Fale com a contabilidade. |
| 422 | `GUIDE_REJECTED` | Any other refusal | Não foi possível gerar. Fale com a contabilidade. |
| 429 | `DAILY_LIMIT_REACHED` | Daily limit of the company | Limite diário atingido. |
| 429 | `TOO_MANY_REQUESTS` | Rate limit per IP | Aguarde um minuto. |
| 502 | `GUIDE_PROVIDER_ERROR` | Serpro failed | Receita indisponível. Tente mais tarde. |
| 503 | `GUIDE_PROVIDER_UNAVAILABLE` | Not configured, or Serpro is down | Serviço indisponível. |
| 504 | `GUIDE_PROVIDER_TIMEOUT` | No answer in time | Tente novamente em alguns minutos. |

## 5. Building the frontend before the credentials arrive

Run the API locally with `SERPRO_MODE=sandbox`. No call leaves the machine and the PDF is marked as
having no value. These periods force a result for `DAS_MEI`, `DAS_SIMPLES` and `DCTFWEB`:

| `period` | Result |
|---|---|
| `2020-01` | 422 `ALREADY_PAID` |
| `2020-02` | 422 `DECLARATION_NOT_FOUND` |
| `2020-03` | 422 `PAYMENT_DATE_REJECTED` |
| `2020-04` | 504 `GUIDE_PROVIDER_TIMEOUT` |
| `2020-05` | 422 `AUTHORIZATION_MISSING` |
| `2020-06` | 201 with notice `PARTIAL_ACTIVE_DEBT` |
| any other | 201 |

## 6. Technical decisions

- **One issue at a time per company** is a unique column (`pending_lock`) holding the company id only while the guide is pending, so the database enforces it across instances. Serpro asks for one request at a time per CNPJ.
- **PDFs live in Postgres**, never in a public folder: they hold tax data and are backed up with the rest. About 160 KB each. Move them to object storage if the table grows too much.
- **Our access check is the only barrier for `DAS_MEI` and `DARF`:** Serpro requires no procuração for those services.
- Failed attempts are kept with Serpro's message codes (`provider_codes`), for support. No Serpro text is stored or logged.
- The certificate comes from the environment as base64. Nothing secret is written to disk.

## Going live

1. Set the `SERPRO_*` variables of `.env.example` and `SERPRO_MODE=production`. The API refuses to start if one is missing.
2. Certificate: `base64 -w0 certificate.pfx`. If the log shows `Unsupported PKCS12 PFX data`, the file uses the old
   format, common in A1 certificates. Convert it first (delete `temp.pem` afterwards, it holds the private key):

   ```bash
   openssl pkcs12 -legacy -in certificate.pfx -nodes -out temp.pem
   openssl pkcs12 -export -in temp.pem -out certificate-new.pfx
   ```
3. Issue one guide of each type for a pilot company and go through the list below.

## Not verified yet

Check these with the real credentials:
1. Authentication (mTLS, `expires_in` in seconds) and the 401 renewal.
2. The refusals in section 4. The trial API only returns success, so the mapping follows the documented codes.
3. Whether Serpro returns `numeroDocumento` and `qrCode` for DARF. The docs say yes, the trial did not.
4. That an overdue DAS without `paymentDate` is consolidated for today.
5. That the contractor's CNPJ holds the procurações. If not, the `AUTENTICAPROCURADOR` flow is needed.

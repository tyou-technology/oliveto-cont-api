# Oliveto API — Project Guide

## Overview

REST API for Oliveto accounting firm. Handles user management, authentication, blog articles, and lead capture. Built with **NestJS 10 + Prisma 5 + PostgreSQL 16**. API responses in English; content fields (article body, lead messages) in **Brazilian Portuguese**.

```
oliveto-api/
├── src/
│   ├── main.ts                    # Bootstrap, global pipes, CORS
│   ├── app.module.ts              # Root module
│   ├── common/                    # Shared decorators, guards, filters, pipes, DTOs
│   └── modules/
│       ├── auth/                  # JWT auth, login, register, refresh token
│       ├── users/                 # User CRUD, profile, role management
│       ├── articles/              # Blog CRUD, publish, slug lookup
│       ├── leads/                 # Lead capture (public) + management (admin)
│       ├── companies/             # Client companies (CNPJ) and which users reach them
│       ├── tax-guides/            # Tax guides through Serpro Integra Contador
│       ├── mail/                  # Transactional emails via Resend
│       └── prisma/                # Global PrismaService
├── prisma/
│   ├── schema.prisma              # Single source of truth
│   ├── migrations/
│   └── seed.ts
├── test/                          # Jest unit + Supertest E2E
├── docker-compose.yml             # Local Postgres + Redis
├── Dockerfile
└── .env.example
```

**Cross-service dependencies:** `LeadsService` → `MailService`. `AuthService` → `UsersService`. `CalculatorOrchestrator` → `ParserCnisService` / `CalculoService` / `EphemeralStorageService`. Calculator controllers → `LeadsService` (createFromCalculator / enrichWithCalculation).

---

## Tech Stack

| Component  | Technology                                     |
| ---------- | ---------------------------------------------- |
| Framework  | NestJS 10, TypeScript 5                        |
| Database   | PostgreSQL 16 + Prisma 5                       |
| Auth       | Passport.js — JWT + Local strategies           |
| Validation | class-validator + class-transformer (+ sanitize-html for output sanitization) |
| Email      | Resend SDK                                     |
| Cache      | Redis (rate limiting, refresh token blacklist) |
| Testing    | Jest + Supertest                               |
| Docs       | Swagger (`@nestjs/swagger`)                    |
| Deploy     | Docker + Railway / Fly.io / VPS                |
| Monitoring | Sentry                                         |

---

## Environment Variables

| Variable                   | Purpose                      | Default / Example                                  |
| -------------------------- | ---------------------------- | -------------------------------------------------- |
| `NODE_ENV`                 | Runtime environment          | `development`                                      |
| `PORT`                     | API port                     | `3001`                                             |
| `DATABASE_URL`             | PostgreSQL connection string | `postgresql://user:pass@localhost:5432/accounting` |
| `REDIS_URL`                | Redis connection             | `redis://localhost:6379`                           |
| `JWT_SECRET`               | Access token signing secret  | min 32 chars                                       |
| `JWT_EXPIRES_IN`           | Access token TTL             | `15m`                                              |
| `JWT_REFRESH_SECRET`       | Refresh token signing secret | min 32 chars                                       |
| `JWT_REFRESH_EXPIRES_IN`   | Refresh token TTL            | `7d`                                               |
| `CORS_ORIGIN`              | Allowed CORS origin(s)       | `http://localhost:3000`                            |
| `RESEND_API_KEY`           | Resend API key               | `re_xxxxxxxxxxxx`                                  |
| `FROM_EMAIL`               | Default sender email         | `contato@yourfirm.com.br`                          |
| `ADMIN_NOTIFICATION_EMAIL` | New-lead alert destination   | `admin@yourfirm.com.br`                            |
| `SENTRY_DSN`               | Sentry error tracking        | `https://xxx@sentry.io/yyy`                        |
| `THROTTLE_TTL`             | Rate limiter window (ms)     | `60000`                                            |
| `THROTTLE_LIMIT`           | Max requests per window      | `60`                                               |
| `PUBLIC_API_URL`           | Public API base (with `/api`), builds logo URLs | `https://api.olivetocontabilidade.com/api` |
| `PARTNER_LOGO_STORAGE_DIR` | Partner logo directory (Docker volume) | `/app/uploads/partners` (`./uploads/partners` local) |
| `PARTNER_LOGO_MAX_MB`      | Max logo upload size         | `2`                                                |
| `USER_AVATAR_STORAGE_DIR`  | User photo directory (same volume) | `/app/uploads/avatars` (`./uploads/avatars` local) |
| `USER_AVATAR_MAX_MB`       | Max user photo upload size   | `2`                                                |
| `FRONT_REVALIDATE_URL`     | Front base URL for ISR webhook (optional) | `http://oliveto_web:3000`             |
| `REVALIDATE_SECRET`        | Shared secret with the front (optional, min 32) | must match the front's value   |
| `SERPRO_MODE`              | `disabled`, `sandbox` (refused in production) or `production` | `disabled`        |
| `SERPRO_CONSUMER_KEY`, `SERPRO_CONSUMER_SECRET`, `SERPRO_CERT_PFX_BASE64`, `SERPRO_CERT_PASSPHRASE`, `SERPRO_CONTRACTOR_CNPJ` | Integra Contador credentials | required when `SERPRO_MODE=production` |
| `TAX_GUIDE_DAILY_LIMIT`    | Guide requests per company per day | `20`                                         |

> Never commit sensitive values. Use `.env` locally; secrets manager in production. Copy `.env.example` to `.env` on setup.

---

## Module Structure Convention

Each feature is a self-contained NestJS module with a consistent internal layout. No service reaches into another module's internals.

| Folder             | Purpose                                                             | Required |
| ------------------ | ------------------------------------------------------------------- | -------- |
| `constants/`       | Centralized constants, message keys, route paths                    | Yes      |
| `dto/`             | Input/output contracts — suffix `Request` / `Response`, never `DTO` | Yes      |
| `entity/`          | Direct Prisma model mirrors (only visible to Service + Repo)        | Yes      |
| `enum/`            | Fixed business domain enumerations                                  | Optional |
| `exception/`       | Custom domain exceptions                                            | Yes      |
| `mapper/`          | Manual object conversion (entity → response)                        | Yes      |
| `repository/`      | Data access abstraction — **only** Prisma calls and Prisma/DB error handling. No business logic, no data transformation. | Yes      |
| `resource/`        | REST controllers                                                    | Yes      |
| `resource/client/` | External service clients                                            | Optional |
| `service/`         | Business rules                                                      | Yes      |
| `types/`           | TypeScript interfaces and type aliases — never inline               | Yes      |
| `utils/`           | Helpers (last resort — prefer domain service or mapper)             | Optional |
| `validation/`      | Custom validators / annotations                                     | Optional |

**Common types** (`src/common/`):

```
common/
├── constants/
│   ├── error-messages.ts        # DB-level error messages
│   ├── prisma-error-codes.ts    # P2002, P2025, P2003
│   └── wide-event.constants.ts
└── types/
    ├── enums.ts                      # Role, LeadStatus, ArticleStatus, LeadOrigin
    └── authenticated-request.type.ts # Express Request + user: JwtPayload
```

**Module-scoped types example:**

```
src/modules/auth/types/
├── token-pair.type.ts       # { accessToken: string; refreshToken: string }
└── jwt-payload.type.ts      # { sub: string; email: string; role: Role }
```

---

## Design Patterns

### 1. No Literal Strings in Implementation Code

All messages, error strings, Prisma codes, log action names, and route paths must live in constants.

```typescript
// ✅
throw new NotFoundException(USER_ERROR_MESSAGES.USER_NOT_FOUND);
if (err?.code === PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT) { ... }
@Controller(USERS_ROUTES.BASE)

// ❌
throw new NotFoundException('User not found');
if (err?.code === 'P2002') { ... }
@Controller('users')
```

### 2. DTO Validation Wall

Every request goes through a DTO with `class-validator` decorators. The global `ValidationPipe` rejects bad input before reaching any service. Services trust their inputs.

### 3. Response Envelope + HATEOAS

`TransformInterceptor` wraps all successful responses. Every response includes a `_links.self` object.

```typescript
// Single resource
{ "data": { ... }, "_links": { "self": { "href": "/articles/slug/my-article", "method": "GET" }, "collection": { ... } } }

// Paginated list
{ "data": [...], "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 }, "_links": { "self": { ... } } }

// Error
{ "error": { "statusCode": 400, "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }
```

**HTTP status codes:**

| Operation             | Status | Body               |
| --------------------- | ------ | ------------------ |
| GET (found)           | 200    | `{ data, _links }` |
| POST (create)         | 201    | `{ data, _links }` |
| PATCH/PUT             | 200    | `{ data, _links }` |
| DELETE                | 204    | _(none)_           |
| POST logout / no-body | 204    | _(none)_           |

Auth endpoints `/auth/login` and `/auth/refresh` return the access token directly (refresh token in an HttpOnly cookie) — no `_links`. **`/auth/register` is admin-only user provisioning** (`@Roles(ADMIN)`): it creates the user and returns the resource envelope (`{ data, _links }`), issuing **no** tokens or session to the caller — there is no public self-registration. `/auth/login`, `/auth/refresh`, and `/auth/logout` are additionally protected by `CsrfOriginGuard` (validates `Origin`/`Referer` against `CORS_ORIGIN` for the cookie-bearing flows).

**HATEOAS links by resource:**

| Resource    | `_links` keys                                   |
| ----------- | ----------------------------------------------- |
| Article     | `self`, `collection`                            |
| Tag         | `self`, `collection`                            |
| Partner     | `self`, `collection`                            |
| Company     | `self`, `collection`                            |
| Tax guide   | `self`, `pdf`, `collection`                     |
| Lead        | `self`, `collection`, `status`, `notes`, `read` |
| User (me)   | `self`, `update`                                |
| User (role) | `self`, `collection`                            |

**Controller pattern:**

```typescript
// Single resource
async findBySlug(@Param('slug') slug: string) {
  const article = await this.articlesService.findBySlug(slug);
  return {
    data: article,
    _links: {
      self:       { href: `/articles/slug/${slug}`, method: 'GET' },
      collection: { href: '/articles',              method: 'GET' },
    },
  };
}

// Paginated list — spread from service result
async listArticles(@Query() query: ArticleQueryDto) {
  const result = await this.articlesService.list(query);
  return { ...result, _links: { self: { href: '/articles', method: 'GET' } } };
}

// Delete — 204, no body
@HttpCode(HttpStatus.NO_CONTENT)
async deleteArticle(@Param('id') id: string): Promise<void> {
  await this.articlesService.delete(id);
}
```

### 4. Role-Based Access Control (RBAC)

Global `JwtAuthGuard` protects all routes. Use `@Public()` to opt out; `@Roles(Role.ADMIN)` for restricted routes.

Roles are ranked `USER < EDITOR < ADMIN < SUPER_ADMIN` (`common/utils/role-hierarchy.util.ts`). `@Roles(X)` is a **minimum**: `RolesGuard` accepts any role ranked at or above X, so `SUPER_ADMIN` passes every `@Roles(Role.ADMIN)`. Never list roles one by one.

```typescript
@Public()
@Post()
createLead(@Body() dto: CreateLeadRequest) { ... }

@Roles(Role.ADMIN)
@Get()
listLeads(@Query() query: LeadQueryRequest) { ... }
```

### 5. Prisma Exception Mapping

`PrismaExceptionFilter` maps Prisma errors globally — no try/catch boilerplate in services.

| Prisma Code | HTTP Status | Meaning                     |
| ----------- | ----------- | --------------------------- |
| P2002       | 409         | Unique constraint violation |
| P2025       | 404         | Record not found            |
| P2003       | 400         | Foreign key violation       |

### 6. Config Module

All configuration via `ConfigService.get()`. No `process.env` calls in the codebase. Startup validation via Joi.

---

## Software Engineering Rules

**Naming** — Reveal intent. Classes: nouns. Methods: verbs. No disinformation, no `cooperativesList` if it's not a list.

**SRP** — Functions do one thing. Max 20 lines, max 2 indentation levels. Same abstraction level throughout.

**Arguments** — Prefer 0–2 args. Max 3. Group related params into an `Input`/`Request` object. No boolean flag args.

**Comments** — Explain _why_, never _what_. Refactor unclear code instead of commenting it.

**Constants** — No magic strings or numbers in business logic. Everything in named constants.

**No `any`** — Explicitly type every method's return value, every parameter. Use `unknown` + narrowing if shape is unknown at design time.

**No Utility Classes** — Avoid static method helpers. Check if logic belongs to a domain entity or injectable service first.

**DRY vs. Accidental Duplication** — Abstract shared business rules. Tolerate duplication between code that changes for different reasons.

**Fail Fast** — Guard clauses at entry points. Throw specific business exceptions.

**Law of Demeter** — Avoid `A.getB().getC().doSomething()`. Encapsulate behavior in the object that owns the data.

**Tell, Don't Ask** — Don't extract state from objects to make decisions externally. Put the logic where the data lives.

**KISS & YAGNI** — Simplest solution that solves the current problem. No speculative abstractions.

**Boy Scout Rule** — Leave code better than you found it. Fix naming and formatting as you go.

**Boundary Isolation** — HTTP requests and Prisma entities must not leak into core business logic. Map at the edges.

**Repository Boundary** — Repositories contain _only_ Prisma calls and Prisma/DB error handling (catching P2002, P2025, etc. and mapping to domain exceptions). No aggregation logic, no data transformation, no business rules. All of that belongs in the service layer.

---

## Common Hurdles & Solutions

### CORS errors from the front-end

`CORS_ORIGIN` must include the protocol (`http://` or `https://`). Set `credentials: true` in `enableCors()`.

### Prisma Client out of sync

Always run `npx prisma generate` + `npx prisma migrate dev` together after schema changes. Add `prisma generate` to the `build` script.

### Duplicate article slug

```typescript
async generateUniqueSlug(title: string): Promise<string> {
  const base = slugify(title, { lower: true, strict: true });
  const exists = await this.prisma.article.findUnique({ where: { slug: base } });
  return exists ? `${base}-${Date.now()}` : base;
}
```

### Refresh token replay after logout

**Implemented.** Refresh tokens carry a `jti`; `TokenBlacklistService` (ioredis, `REDIS_CLIENT` provider in `AuthModule`) stores the `jti` in a Redis blacklist with TTL = remaining token lifetime. `AuthService.refresh` rejects any blacklisted `jti`, and revokes the presented token's `jti` on every refresh (**rotation**) and on logout. JWT algorithm is pinned to `HS256` on both sign and verify.

### Rate limiting not working behind a reverse proxy

```typescript
app.getHttpAdapter().getInstance().set('trust proxy', 1); // main.ts
```

### Stored XSS — sanitize user content on write

User-supplied content is sanitized server-side in the service layer via `@common/utils/sanitize.util` (backed by `sanitize-html`). Article `content` goes through `sanitizeRichText` (tag/attribute allowlist, drops scripts and `javascript:`); plain-text fields (article `title`/`briefing`/SEO, all lead free-text) go through `stripHtml` (removes tags, then faithfully restores entities so `&`/accents survive). Add the matching call when introducing any new free-text field.

### Large CNIS upload exhausts memory

`FileInterceptor` for `/calculadora/upload` sets a hard `limits.fileSize` ceiling (`UPLOAD_LIMITS.hardCeilingMb`) so Multer aborts before buffering. The precise business limit (`CNIS_MAX_FILE_MB`) is still enforced afterward in `CnisFileValidator`.

### Public-facing ids must be unguessable

`Lead` and `CalculationJob` use `@default(uuid())` (not `cuid()`) because their ids gate access on **public** endpoints (calculator result/enrich). Use `uuid()` for any new model exposed without auth. Calculator lead enrichment also refuses non-`CALCULADORA_INSS` leads, and `GET /articles` is admin-only (anonymous reads go through `/articles/published` and published-only slug lookup).

### N+1 on article list with author

Always use `include` or `select` explicitly for relation data:

```typescript
this.prisma.article.findMany({
  include: { author: { select: { id: true, name: true, avatarUrl: true } } },
});
```

### Email sending blocks the request

Fire-and-forget — don't await `MailService`:

```typescript
this.mailService
  .sendNewLeadAlert(lead)
  .catch((err) => this.logger.error('Failed to send lead alert email', err));
```

---

## Logging — Wide Events

One structured JSON event per request. No scattered `console.log`. Build context throughout the request; emit once in `WideEventInterceptor`.

**Core principles:**

1. One event per request with all relevant fields.
2. High cardinality: include `user_id`, `request_id`, `lead_id`, `article_slug`.
3. Never log passwords, tokens, CPFs, or full emails — mask with `maskEmail()` / `maskPhone()`.
4. Use concrete values: `error.code: "P2002"`, not `"something went wrong"`.
5. Log business context, not implementation details.

**Enriching from services:**

```typescript
function enrichEvent(req: Request, context: Record<string, unknown>): void {
  Object.assign(req['wideEvent'], context);
}
```

**Wide event example — successful login:**

```json
{
  "timestamp": "2025-03-10T14:23:01.412Z",
  "request_id": "req_8f7a2b3c",
  "service": "accounting-api",
  "method": "POST",
  "path": "/auth/login",
  "status_code": 200,
  "duration_ms": 187,
  "outcome": "success",
  "ip": "187.12.34.56",
  "auth": {
    "action": "login",
    "method": "local",
    "user_id": "clx7abc123",
    "user_role": "ADMIN",
    "token_expires_in": "15m"
  }
}
```

**DB query context** (via Prisma middleware):

```json
{
  "db": {
    "query_count": 3,
    "total_ms": 45,
    "slowest_ms": 28,
    "slowest_model": "Article",
    "slowest_action": "findMany",
    "slow_query_detected": false
  }
}
```

**Enrichment blocks per module:**

| Module   | Key fields                                                                       |
| -------- | -------------------------------------------------------------------------------- |
| Auth     | `action`, `method`, `user_id`, `user_role`, `token_expires_in`, `failure_reason` |
| Users    | `action`, `user_id`, `target_user_id`, `role_change`                             |
| Articles | `action`, `article_id`, `slug`, `status`                                         |
| Leads    | `action`, `lead_id`, `service_interest`, `source`, `has_phone`, `message_length` |

**Tail sampling (production):**

```typescript
function shouldStore(event: Record<string, unknown>): boolean {
  if (event.status_code >= 400) return true;
  if (event.duration_ms > 1000) return true;
  if (event.db?.slow_query_detected) return true;
  if (event.user?.role === 'ADMIN') return true;
  if (event.lead?.id) return true;
  return Math.random() < 0.1; // sample 10% of healthy requests
}
```

---

## Testing

```
test/
├── app.e2e-spec.ts
├── jest-e2e.json
└── modules/
    ├── users/    # users.controller.spec.ts, users.service.spec.ts
    ├── articles/
    └── ...       # one spec per controller/service
```

**Always use path aliases** — never deep relative paths:

```typescript
import { PaginationQueryDto } from '@common/dto/pagination.dto';
import { UsersService } from '@modules/users/users.service';
```

**Service spec pattern:**

```typescript
// Fixtures
const mockUser = { id: 'cuid_1', email: '...', passwordHash: '...', role: 'ADMIN' };
const safeUser = (overrides = {}) => {
  const u = { ...mockUser, ...overrides };
  delete u.passwordHash;
  return u;
};

// Prisma error helpers
const prismaP2002 = () => Object.assign(new Error('Unique constraint'), { code: 'P2002' });
const prismaP2025 = () => Object.assign(new Error('Record not found'), { code: 'P2025' });
const dbError = () => new Error('Connection refused');

// Prisma mock
const mockPrisma = { user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() } };
```

**Required scenarios per method:**

| Type       | Examples                                            |
| ---------- | --------------------------------------------------- |
| Happy path | Expected data, correct Prisma args, pagination meta |
| Not found  | `null` from Prisma → `NotFoundException`            |
| Conflict   | P2002 → `ConflictException`                         |
| DB error   | Generic error propagates as-is                      |
| Security   | `passwordHash` never appears in any return value    |

**Commands:**

```bash
npm run test          # Unit tests
npm run test:watch    # Watch mode
npm run test:cov      # Coverage report
npm run test:e2e      # E2E tests
```

---

## Dev Setup

```bash
git clone <repo-url> && cd accounting-api
npm install
cp .env.example .env      # fill in local values
docker compose up -d      # Postgres + Redis
npx prisma migrate dev
npx prisma db seed
npm run start:dev         # http://localhost:8080
npx prisma studio         # http://localhost:5555
```

---

## Post-Implementation Checklist

### Code & Tests

- [ ] Unit + E2E tests pass
- [ ] Tests written for new/changed functionality
- [ ] ESLint + Prettier: no warnings
- [ ] No `console.log` / `debugger` leftovers
- [ ] Swagger decorators on new endpoints

### Database

- [ ] Migration created, applied, and reversible
- [ ] `prisma generate` run after schema change
- [ ] Indexes added for new query patterns
- [ ] Seed updated if needed

### API

- [ ] DTOs with `class-validator` for all new inputs
- [ ] `@Public()` / `@Roles()` correctly set
- [ ] Rate limiting on public endpoints
- [ ] Responses follow the envelope pattern
- [ ] Edge cases handled: duplicate slug, missing relations, invalid status transitions

### Security

- [ ] No secrets in code or logs
- [ ] Passwords hashed with bcrypt (cost ≥ 10)
- [ ] Separate JWT secrets for access and refresh tokens
- [ ] Refresh token rotation implemented

### Deploy & Infra

- [ ] New env vars added to production + documented in `.env.example`
- [ ] Docker build succeeds
- [ ] Health check responds 200 (`GET /health`)
- [ ] `prisma migrate deploy` runs successfully in production

### Monitoring & Docs

- [ ] No new Sentry errors after deploy
- [ ] Logs contain no sensitive data
- [ ] `CLAUDE.md`, `.env.example`, and CHANGELOG updated
- [ ] Swagger docs reflect new/changed endpoints

---

## Calculadora INSS Module (`src/modules/calculator/`)

Async restitution calculator for INSS contributions above the ceiling. Ingests an analytic CNIS PDF, computes monthly excess, updates by SELIC, applies the 5-year prescription, and enriches the existing lead.

**Flow:** `POST /api/v1/calculadora/lead` (public, strict throttle) records LGPD consent and returns `{ leadId }`. `POST /api/v1/calculadora/upload` (multipart `cnis`, public, strict) validates the PDF (MIME + `%PDF` signature + size ≤ `CNIS_MAX_FILE_MB`), saves it to ephemeral storage, creates a `CalculationJob`, enqueues a BullMQ job, and returns `202 { jobId }`. A `CalculationProcessor` worker runs parser → engine via `CalculatorOrchestratorService`, persists the aggregated result on the job, and **discards the PDF** (LGPD). `GET /api/v1/calculadora/resultado/:jobId` returns `{ statusAnalise, ...resultado }`. `POST /api/v1/calculadora/lead/:id/contato` enriches the lead with aggregates from the latest concluded job + optional e-mail (V8).

**Engine rules (fiscally correct version, values isolated in seed/config — pending Oliveto V1–V9):**
- INSS per source is capped at `min(remuneração, teto)`; excess = `MAX(0, INSS_pago_total − Recolhimento_Máximo)`, compared against the **Recolhimento Máximo** (ordered teto allocation: Empregado/Agente Público progressive → Cooperado 20% → Não Cooperado 11%), never against the ceiling in reais.
- Modality comes from the CNIS **Forma** column, never the CNPJ. `Modalidade.REVISAR` is the sentinel for empty/unknown Forma (0% + manual-review flag), distinct from `RPPS` (excluded).
- Prescription: `cutoff = (year−5)*100 + month`; prescribed competências stay in the detail with excess computed but `valorRestituir = 0`.
- SELIC: BCB series **4390** (% a.m.), accumulated as a sum from `c+2` to `r−1` **+ 1% fixed** in the restitution month; never multiplicative. Competência cujo recolhimento (`c+1`) cai **no mês de referência `r` ou depois** rende **0%** (nem o +1% se aplica) — regra confirmada na planilha-mestre da Oliveto. Intermediate values are not rounded — only display fields round to 2 decimals.

**Reference data & jobs:** `Teto`, `Aliquota`, `FaixaAgentePublico`, `Selic`, `CalculationJob` tables, seeded by `prisma/seeds/calculator-reference.seed.ts` (teto/alíquotas/faixas **2021–2026**, valores oficiais §V9). Flat aliquotas are **canonical in the `Aliquota` table** (não há mais constantes de taxa no código). `CalculoService` carrega Teto/Faixa/Alíquota/Selic em snapshots imutáveis (`ReferenceSnapshot`/`SelicSnapshot`) **uma vez por cálculo** e roda o motor síncrono em memória. A chamada à série 4390 do BCB vive em `BcbSelicClient` (`resource/client/`, com timeout). SELIC is kept current by a monthly CRON (`SelicService.sincronizarJanela`, series 4390) and backfilled once via `npm run seed:selic` (uses `SELIC_BACKFILL_START`).

**Env vars:** `REDIS_URL` (required — fila), `CNIS_MAX_FILE_MB` (15), `EPHEMERAL_STORAGE_DIR` (`./tmp/cnis`), `SELIC_BACKFILL_START` (`01/01/2021`).

**Validado pela Oliveto (Respostas Seção 15 — Calculadora INSS v1.0):** V1–V10 confirmados. Motor, ordem de alocação, série 4390/acumulação, classificação por Forma, prescrição e coleta de e-mail alinhados. Seed completo (2021–2026); bateria de regressão oficial A–G + Francisco 01/2022 em `test/.../calculo-regressao.spec.ts`. `fontesPagadorasCount` (V10) exposto pelo motor e persistido no lead.

**Parser (formato real do CNIS):** linha analítica é **competência-primeiro** (`MM/AAAA CNPJ[s] Forma Remuneração [Indicadores]`); extratos recentes truncam a coluna Contratante para a **raiz do CNPJ** (o completo vem em Estabelecimento — usado como identidade da fonte). O motor **ignora competências sem teto configurado** (CNIS antigo fora da janela analisável, ex.: pré-2021).

**Regressão Francisco (RNF14) — reconciliada e integrada:** sobre o CNIS real (janela 01/2021–12/2025, ref. 03–10/2026) o motor reproduz **exatamente** `totalPrincipal 12.132,84`, `competenciasComCredito 51` e `maiorExcessoMensal 07/2025 = 713,85`. Teste em `calculo-regressao.spec.ts` (condicional à fixture `__fixtures__/francisco-cnis.local.json`, **gitignored** por conter PII; faz skip se ausente). SELIC semeada via `npm run seed:selic`.

**Pendências restantes:** (1) `totalAtualizadoSelic` do doc (`14.424,63`) **não é ancorado** no teste: depende da data de referência e da vintage da SELIC (a RFB recalcula na transmissão; o doc avisa que varia) — nos meses que cravam o principal o atualizado dá ~15,0–15,5k com a 4390 atual; (2) faixas **2026 são aproximação** até a portaria interministerial 01/2026 sair no DOU. DIRF/PERDCOMP são Fase 2.

## Users admin (`src/modules/users/`)

Admin panel endpoints (all `@Roles(ADMIN)`): `GET /users` (ordered by `createdAt`), `POST /users` (`{ name, email, password, role }` + file `avatar?`), `PATCH /users/:id` (`{ name?, email?, removeAvatar? }` + file `avatar?`), `PATCH /users/:id/role` (`{ role }`), `PATCH /users/:id/password` (`{ password }`, 204). `PATCH /users/me` takes `{ name?, password?, removeAvatar? }` + file `avatar?` (own photo). The three write endpoints accept JSON **or** multipart (multer only parses multipart).

**User photos:** `UserAvatarService` validates (`USER_AVATAR_MAX_MB`, real PNG/JPEG/WebP via sharp, no SVG), center-crops to a **256×256 WebP** without metadata, and stores it through `USER_AVATAR_STORAGE` (`LocalUserAvatarStorage`, `<uuid>.webp` on the same `/app/uploads` volume as the logos, served at `/api/uploads/avatars/*` by `registerUserAvatarStatic`). The DB keeps `users.avatar_key`; `UsersRepository` and `ArticlesRepository` (author) turn it into an absolute `avatarUrl` from `PUBLIC_API_URL`. The old `avatar_url` column is legacy: read only when there is no key, cleared on upload/removal, still written by public `/auth/register`. A new file replaces the photo, `removeAvatar: true` drops it; the old file is deleted only after the DB commit, a new file is deleted if the write fails. Permission checks run before any file work.

Permission rules live in `policy/user-access.policy.ts` and are checked in `UsersService` with the actor's **stored** role (the token role may be 15 min stale) → 403:
- nobody manages (edit, change role) a user ranked above them; nobody assigns a role above their own; nobody changes their own role;
- passwords: `SUPER_ADMIN` changes anyone's; others change their own and those of users ranked strictly below them (an ADMIN cannot change another ADMIN's password).

Changing a password stamps `users.password_changed_at`; `/auth/refresh` rejects refresh tokens issued before it, so other sessions end within the access-token lifetime. Migration `20261203000100_users_admin` promoted the two owner accounts to `SUPER_ADMIN`.

## Tax guides (`src/modules/companies/`, `src/modules/tax-guides/`)

Clients generate and recalculate DAS MEI, DAS Simples, DCTFWeb and DARF through Serpro. **Contract, error codes, rules and what is still unverified: [`docs/specs/tax-guides.md`](docs/specs/tax-guides.md).** This is core code (money, tax identity): human review before merge.

- **Access:** every client route goes through `CompaniesService.findAccessible`, which answers 404 for a company the user is not linked to. The CNPJ always comes from the stored company, never from the request; for DAS MEI and DARF Serpro itself checks no procuração.
- **One issue at a time per company** through the unique `tax_guides.pending_lock` column. Keep `PENDING_EXPIRES_MS` above the sum of the `SERPRO_HTTP` timeouts.
- **Serpro replies:** a guide exists only if there is a PDF; many refusals come with HTTP 200. New message codes go in `constants/serpro.constants.ts`. Never return or log Serpro's text.
- **DARFs are immutable:** archive and register again.
- **Machine-readable errors:** an exception whose response has `code` sends it as `error.code`; the others keep the HTTP status name.
- **E2E** (`test/modules/tax-guides/tax-guides.e2e-spec.ts`) needs a migrated Postgres and Redis, never the production ones.

## Partners Module (`src/modules/partners/`)

Logos + links shown in the "Parceiros." grid on the site home, managed by ADMINs.

**Endpoints:** `GET /api/partners/active` (public — only active, ordered by `displayOrder` then `name`, returns `{ id, name, logoUrl, linkUrl }`); `GET /api/partners`, `GET /api/partners/:id`, `POST /api/partners`, `PATCH /api/partners/:id`, `DELETE /api/partners/:id` (all `@Roles(ADMIN)`). POST/PATCH are **multipart**: fields `name`, `linkUrl`, `displayOrder?`, `isActive?` + file `logo` (required on create, optional on update = replace).

**Shared upload code** lives in `src/common/uploads/` (`ImageStorage` interface, `LocalImageStorage`, `isAcceptedImage`, `registerUploadStatic`, `IMAGE_KEY_PATTERN`); partner logos and user photos are thin configurations of it.

**Logo pipeline:** `PartnerLogoValidator` checks size (`PARTNER_LOGO_MAX_MB`) and the **real format via sharp** (PNG/JPEG/WebP only — **SVG is rejected**, it could carry script and is served from our origin; client MIME/extension are ignored) → `PartnerLogoProcessor` normalizes to WebP ≤ 480×240, no upscaling, metadata stripped → `PartnerLogoStorage` (interface, token `PARTNER_LOGO_STORAGE`; today `LocalPartnerLogoStorage` on the `oliveto_partner_uploads` volume, `<uuid>.webp` keys). The DB stores only `logoKey`; the mapper builds `logoUrl` from `PUBLIC_API_URL`, so a domain change needs no data migration. Swapping to S3/R2/Blob = a new storage class.

**Consistency:** a new file is removed if the DB write fails; on replace/delete the old file is removed only after the DB commit. Removal never throws and refuses keys outside the `<uuid>.webp` pattern (path traversal).

**Serving:** `registerPartnerLogoStatic()` in `main.ts` (after helmet) exposes the directory at `/api/uploads/partners/*` via `useStaticAssets` — `Cache-Control: max-age=1y, immutable` (new upload = new key), `Cross-Origin-Resource-Policy: cross-origin` (the front loads them from another origin), no index, dotfiles denied, misses fall through to Nest's JSON 404. **Do not use `@nestjs/serve-static`**: its SPA fallback stats `index.html` on every miss (500 on a missing logo).

**Front revalidation:** after create/update/delete, `FrontRevalidationClient` (`src/modules/revalidation/`) fires `POST {FRONT_REVALIDATE_URL}/api/revalidate/` (trailing slash: the front uses `trailingSlash: true`) with header `x-revalidate-secret` and body `{ tag: "partners" }` — fire-and-forget, 3 s timeout, never fails the request; disabled when either env var is missing (the front's hourly ISR still applies).

**Multipart gotcha:** the global pipe's `enableImplicitConversion` turns the string `"false"` into `true`. Boolean multipart fields must use the explicit `toBoolean` transform (`common/utils/to-boolean.transform.ts`).

**Backups:** the `oliveto_partner_uploads` volume holds the only copy of the logos and user photos — back it up together with the database.

---

> **Last updated:** 2026-12-23 · **Maintainer:** @caetanojpo

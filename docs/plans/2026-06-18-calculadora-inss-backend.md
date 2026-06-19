# Calculadora de Restituição do Teto INSS — Plano de Implementação (Back-end)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar um novo módulo `calculator` à Oliveto API (NestJS) que ingere o CNIS analítico, calcula o INSS recolhido acima do teto por competência (motor de cálculo), atualiza pela SELIC, respeita a prescrição de 5 anos e devolve a estimativa de restituição, enriquecendo o lead existente.

**Architecture:** Módulo isolado dentro da app NestJS existente, reaproveitando `PrismaModule`, `LeadsModule`, auth/authz e os filtros/interceptors globais. Processamento **assíncrono** via fila BullMQ sobre o Redis já configurado (`ioredis`): `POST /upload` valida o PDF, cria um job e devolve `{ jobId }`; um worker roda parser + motor de cálculo; `GET /resultado/:jobId` consulta o resultado. Dados de referência (teto, alíquotas, faixas progressivas, SELIC mensal) ficam em tabelas novas versionadas por ano, populadas por seed; a SELIC mensal é mantida por um CRON contra a série BCB 4390 e **acumulada em runtime**. Arquivos são processados em storage efêmero e descartados após o cálculo (LGPD).

**Tech Stack:** NestJS 10, Prisma 5, PostgreSQL 16, Redis (ioredis) + **BullMQ** (novo), `@nestjs/schedule` (novo, CRON), `pdf-parse` (novo, extração de texto do CNIS), class-validator, Swagger, Jest + Supertest.

## Global Constraints

Valores e regras copiados verbatim do Documento Técnico v0.2 e do documento de engenharia reversa. Toda task implicitamente herda esta seção.

- **Stack fixa:** NestJS + Prisma + PostgreSQL + Redis. Não introduzir ORM/fila alternativos. Reusar `PrismaService`, `LeadsService`, decorators `@Public()`/`@Roles()`, filtros e `TransformInterceptor` globais.
- **Padrão de módulo (CLAUDE.md):** cada módulo tem `constants/`, `dto/` (sufixo `Request`/`Response`, nunca `DTO`), `entity/`, `enum/`, `exception/`, `mapper/`, `repository/` (só Prisma + erros Prisma), `resource/` (controllers), `service/` (regras de negócio), `types/`. Controllers retornam envelope `{ data, _links }` ou `{ data, meta, _links }`; DELETE/sem-corpo = 204.
- **Sem literais soltos:** mensagens, códigos Prisma, rotas, action names em constantes. **Sem `any`** — tipar retorno e parâmetros; usar `unknown` + narrowing. SRP, funções ≤ 20 linhas, ≤ 2 níveis de indentação, Fail Fast com guard clauses.
- **Precisão (RNF11):** cálculos com decimais; **arredondar só na exibição (2 casas)**; não arredondar passos intermediários. Caso de regressão (Francisco) é teste obrigatório.
- **Alvo de regressão (Seção 8 do doc técnico, janela 01/2021–12/2025, corte 01/05/2021):** `totalPrincipal = 12132.84`, `totalAtualizadoSelic = 14424.63`, `competenciasComCredito = 51`, `maiorExcessoMensal = 713.85` (07/2025), tolerância de centavos. Conferências mês a mês: 10/2021 → inssPago 1916.69, recMax 1286.71, excesso 629.97, selic 46.62%, atualizado 923.67; 01/2022 → 1550.76 / 1417.44 / 133.32 / 44.20% / 192.25; 07/2025 → 2345.33 / 1631.48 / 713.85 / 2.28% / 730.13; 02/2021 → excesso 1286.71 porém **prescrita** → restituível 0.
- **Mapeamento Forma → alíquota (decidido pela coluna "Forma" do CNIS, NUNCA pelo regime do CNPJ):** `Cooperado`/`Filantropia` = 20%; `Não Cooperado`/`Normal` = 11%; `Empregado`/`Agente Público` = progressiva (faixas/ano); `RPPS` = 0% (excluir); vazio/desconhecido = 0% + flag "revisar manualmente".
- **Excesso = `MAX(0, INSS_pago_total − Recolhimento_Máximo)`** — comparar contra o Recolhimento Máximo, **não** contra o teto em reais. Recolhimento Máximo via **alocação ordenada do teto** (Decreto 3.048/99 art. 64): Empregado/Agente Público (progressiva) → Cooperado (20%) → Não Cooperado (11%), cada modalidade consumindo o saldo do teto. Com modalidade única, simplifica para `teto × alíquota`.
- **Prescrição:** `cutoff(hoje) = (ano−5)*100 + mês` (AAAAMM); `competenciaChave >= cutoff ? NAO_PRESCRITO : PRESCRITO`. Prescritas continuam no detalhamento com excesso calculado mas `valorRestituir = 0`.
- **SELIC:** série BCB **4390** (acumulada no mês, % a.m.) — NÃO série 11. Acumulação (IN RFB 2.055/2021): somar taxas mensais do mês seguinte ao recolhimento (c+2, pois CI recolhe no mês seguinte à competência) até o mês anterior à restituição, **+ 1% fixo** no mês da restituição. Soma de percentuais (juros simples), nunca composição multiplicativa. `valorAtualizado = valorRestituir × (1 + selicAcum/100)`.
- **LGPD (RNF03/04):** consentimento registrado (data/hora) antes do upload; PDFs em storage efêmero, apagados ≤ 24h após o cálculo; reter apenas agregados no lead; nenhum dado bancário; sem PII em log (mascarar com `maskEmail`/`maskPhone`).
- **Upload (RNF02):** aceitar apenas PDF, validar MIME + assinatura (`%PDF`) + tamanho (limite 15 MB); rate-limit `strict` (10 req/60s) nas rotas públicas.
- **Pendências de validação (Seção 15 do doc — "A VALIDAR"):** a comparação contra recolhimento máximo (V1), série 4390 (V2), regra de acumulação + data de referência (V3), ordem de alocação (V4), mostrar prescritas (V7), coleta de e-mail (V8) e a tabela oficial de teto/faixas por ano (V9) **ainda dependem do aceite da Oliveto**. Implementar a versão fiscalmente correta descrita acima, mas isolar valores de referência em seed/config para troca sem refactor. **Não** implementar parser/cruzamento DIRF (fase 2) nem visão PERDCOMP no MVP.

---

## Estrutura de arquivos

Novo módulo `src/modules/calculator/` seguindo o layout-padrão. Submódulos lógicos co-localizados (reference, selic, parser, engine, upload, result) dentro do mesmo módulo NestJS para manter coesão de domínio.

```
src/modules/calculator/
├── calculator.module.ts                 # Wire: imports PrismaModule, LeadsModule, BullMQ queue, Schedule
├── constants/
│   ├── calculator.constants.ts          # Rotas, action names, limites de upload, MIME
│   ├── modalidade.constants.ts          # Mapa Forma→Modalidade→alíquota
│   └── selic.constants.ts               # URL série 4390, nome da fila/job
├── enum/
│   └── modalidade.enum.ts               # Modalidade, StatusPrescricional, StatusAnalise
├── dto/
│   ├── upload-query.dto.ts              # leadId no body multipart
│   ├── create-calc-lead.dto.ts         # nome, telefone, consentimentoLgpd
│   ├── contact-lead.dto.ts             # aciona CTA (email opcional)
│   └── result-response.dto.ts          # Swagger do payload de resultado
├── types/
│   ├── registro-cnis.type.ts           # RegistroCnis { competencia, cnpj, modalidade, remuneracao }
│   ├── competencia-detalhe.type.ts     # CompetenciaDetalhe (linha do detalhe)
│   ├── calculo-resultado.type.ts       # CalculoResultado (payload agregado)
│   └── faixa-progressiva.type.ts       # FaixaProgressiva { salarioDe, salarioAte, aliquota, taxaDeduzir }
├── entity/
│   └── job-result.entity.ts            # Swagger entity do resultado
├── exception/
│   ├── job-not-found.exception.ts
│   ├── invalid-file.exception.ts
│   └── competencia-sem-teto.exception.ts
├── repository/
│   ├── reference.repository.ts         # Prisma: teto, aliquota, faixas por ano/competência
│   └── selic.repository.ts             # Prisma: upsert/find SELIC mensal
├── service/
│   ├── reference.service.ts            # consultaTeto, aliquotaPorModalidade, faixaPara
│   ├── selic.service.ts                # mantém série mensal, acumula em runtime, CRON BCB 4390
│   ├── parser-cnis.service.ts          # PDF → RegistroCnis[]; normaliza CNPJ e Forma
│   ├── calculo.service.ts              # NÚCLEO: base, alíquota, recMáximo, excesso, prescrição, atualização
│   └── calculator-orchestrator.service.ts  # liga parser→cálculo; persiste resultado; descarta arquivo
├── resource/
│   ├── upload.controller.ts            # POST /v1/calculadora/upload (multipart)
│   ├── result.controller.ts            # GET  /v1/calculadora/resultado/:jobId
│   └── calc-lead.controller.ts         # POST /v1/calculadora/lead, POST /v1/calculadora/lead/:id/contato
├── processor/
│   └── calculation.processor.ts        # BullMQ worker: consome job, chama orchestrator
└── storage/
    └── ephemeral-storage.service.ts    # grava PDF em tmp, lê, apaga (LGPD)
```

Tabelas novas no `prisma/schema.prisma`: `Teto`, `Aliquota`, `FaixaAgentePublico`, `Selic`, `CalculationJob` (estado do job + resultado agregado), e extensão de `Lead`. Seeds em `prisma/seed.ts` (estender o existente).

---

## Task 1: Dependências e configuração base

**Files:**
- Modify: `package.json` (dependencies)
- Modify: `src/app.module.ts:18-65` (imports)
- Modify: `.env.example`
- Modify: `src/app.module.ts` (Joi schema, `:22-37`)

**Interfaces:**
- Produces: `BullModule` registrado com conexão Redis; `ScheduleModule.forRoot()`; novas env vars `REDIS_URL` (já existe, tornar obrigatória para a fila), `CNIS_MAX_FILE_MB` (default 15), `EPHEMERAL_STORAGE_DIR` (default `./tmp/cnis`), `SELIC_BACKFILL_START` (default `01/01/2021`).

- [ ] **Step 1: Instalar dependências**

```bash
cd C:/Workarea/T_YOU/oliveto_cont
npm install @nestjs/bullmq bullmq @nestjs/schedule pdf-parse
npm install -D @types/pdf-parse
```

- [ ] **Step 2: Registrar BullMQ + Schedule no AppModule**

Em `src/app.module.ts`, adicionar aos `imports` (após `ThrottlerModule`):

```typescript
import { BullModule } from '@nestjs/bullmq';
import { ScheduleModule } from '@nestjs/schedule';

// dentro de imports:
ScheduleModule.forRoot(),
BullModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    connection: { url: config.get<string>('REDIS_URL') ?? 'redis://localhost:6379' },
  }),
}),
```

- [ ] **Step 3: Estender o schema Joi de validação**

Em `src/app.module.ts` no `validationSchema`, acrescentar:

```typescript
REDIS_URL: Joi.string().required(),
CNIS_MAX_FILE_MB: Joi.number().default(15),
EPHEMERAL_STORAGE_DIR: Joi.string().default('./tmp/cnis'),
SELIC_BACKFILL_START: Joi.string().default('01/01/2021'),
```

- [ ] **Step 4: Documentar env vars** em `.env.example` (REDIS_URL, CNIS_MAX_FILE_MB, EPHEMERAL_STORAGE_DIR, SELIC_BACKFILL_START) com comentários.

- [ ] **Step 5: Verificar boot**

Run: `npm run build`
Expected: build sem erros TypeScript.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/app.module.ts .env.example
git commit -m "chore(calculator): add bullmq, schedule and pdf-parse deps + env config"
```

---

## Task 2: Schema Prisma — tabelas de referência, SELIC, job e extensão de Lead

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/<timestamp>_calculator_module/migration.sql` (via `prisma migrate dev`)

**Interfaces:**
- Produces: models `Teto`, `Aliquota`, `FaixaAgentePublico`, `Selic`, `CalculationJob`; enums `Modalidade`, `JobStatus`; extensão de `Lead` com colunas da calculadora. Estes models são consumidos por `reference.repository.ts`, `selic.repository.ts`, `calculator-orchestrator.service.ts` e `leads.service`.

- [ ] **Step 1: Adicionar enums e models ao `prisma/schema.prisma`**

```prisma
enum Modalidade {
  COOPERADO
  FILANTROPIA
  NAO_COOPERADO
  NORMAL
  EMPREGADO_AGENTE_PUBLICO
  RPPS
}

enum JobStatus {
  PENDING
  PROCESSING
  CONCLUIDA
  FAILED
}

model Teto {
  id               String   @id @default(cuid())
  vigenciaDe       DateTime @map("vigencia_de") @db.Date
  competenciaChave Int      @unique @map("competencia_chave") // AAAAMM da vigência
  teto             Decimal  @db.Decimal(12, 2)
  reajuste         Decimal? @db.Decimal(6, 4)
  legislacao       String?
  createdAt        DateTime @default(now()) @map("created_at")
  updatedAt        DateTime @updatedAt @map("updated_at")

  @@index([competenciaChave])
  @@map("teto")
}

model Aliquota {
  id         String     @id @default(cuid())
  ano        Int
  modalidade Modalidade
  percentual Decimal    @db.Decimal(5, 4) // 0 quando usa faixas
  usaFaixas  Boolean    @default(false) @map("usa_faixas")
  createdAt  DateTime   @default(now()) @map("created_at")
  updatedAt  DateTime   @updatedAt @map("updated_at")

  @@unique([ano, modalidade])
  @@map("aliquotas")
}

model FaixaAgentePublico {
  id          String   @id @default(cuid())
  ano         Int
  salarioDe   Decimal  @map("salario_de") @db.Decimal(12, 2)
  salarioAte  Decimal  @map("salario_ate") @db.Decimal(12, 2)
  aliquota    Decimal  @db.Decimal(5, 4)
  taxaDeduzir Decimal  @map("taxa_deduzir") @db.Decimal(12, 2)
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt @map("updated_at")

  @@index([ano, salarioDe])
  @@map("faixas_agente_publico")
}

model Selic {
  id               String   @id @default(cuid())
  competenciaChave Int      @unique @map("competencia_chave") // AAAAMM
  taxaMensal       Decimal  @map("taxa_mensal") @db.Decimal(8, 4) // série 4390, % a.m.
  createdAt        DateTime @default(now()) @map("created_at")
  updatedAt        DateTime @updatedAt @map("updated_at")

  @@map("selic")
}

model CalculationJob {
  id           String    @id @default(cuid())
  status       JobStatus @default(PENDING)
  leadId       String?   @map("lead_id")
  lead         Lead?     @relation(fields: [leadId], references: [id])
  resultado    Json?     // CalculoResultado agregado
  erro         String?   @db.Text
  createdAt    DateTime  @default(now()) @map("created_at")
  completedAt  DateTime? @map("completed_at")

  @@index([status])
  @@map("calculation_jobs")
}
```

- [ ] **Step 2: Estender o model `Lead`**

Acrescentar ao model `Lead` (após `notes`):

```prisma
  valorAtualizado        Decimal?  @map("valor_atualizado") @db.Decimal(14, 2)
  valorPrincipal         Decimal?  @map("valor_principal") @db.Decimal(14, 2)
  totalPrescrito         Decimal?  @map("total_prescrito") @db.Decimal(14, 2)
  competenciasComCredito Int?      @map("competencias_com_credito")
  maiorExcessoMensal     Decimal?  @map("maior_excesso_mensal") @db.Decimal(14, 2)
  periodoAnalisado       Json?     @map("periodo_analisado")
  modalidades            Json?
  resumoPorAno           Json?     @map("resumo_por_ano")
  consentimentoLgpd      DateTime? @map("consentimento_lgpd")
  calculationJobs        CalculationJob[]
```

Acrescentar `CALCULADORA_INSS` ao enum `LeadOrigin`:

```prisma
enum LeadOrigin {
  CONTACT_FORM
  NEWSLETTER
  REFERRAL
  SOCIAL_MEDIA
  GOOGLE_ADS
  ORGANIC_SEARCH
  CALCULADORA_INSS
}
```

- [ ] **Step 3: Gerar migration + client**

Run: `npx prisma migrate dev --name calculator_module && npx prisma generate`
Expected: migration criada e aplicada; client regenerado sem erro.

- [ ] **Step 4: Verificar reversibilidade**

Run: `npx prisma migrate reset --force --skip-seed && npx prisma migrate deploy`
Expected: aplica do zero sem erro.

- [ ] **Step 5: Commit**

```bash
git add prisma/schema.prisma prisma/migrations
git commit -m "feat(calculator): add teto, aliquotas, faixas, selic, job models + extend lead"
```

---

## Task 3: Seeds de dados de referência (teto, alíquotas, faixas)

**Files:**
- Modify: `prisma/seed.ts`
- Create: `prisma/seeds/calculator-reference.seed.ts`
- Test: `test/modules/calculator/reference.service.spec.ts` (cobre leitura na Task 4; aqui validamos só a presença do seed via spec de smoke opcional)

**Interfaces:**
- Consumes: models da Task 2.
- Produces: função `seedCalculatorReference(prisma: PrismaClient): Promise<void>` chamada pelo `prisma/seed.ts`. Valores oficiais 2021–2026 (doc técnico Seção 10.1).

- [ ] **Step 1: Criar `prisma/seeds/calculator-reference.seed.ts`**

```typescript
import { PrismaClient, Modalidade } from '@prisma/client';

const TETO_POR_VIGENCIA = [
  { ano: 2021, teto: 6433.57, legislacao: 'Portaria SEPRT/ME 477/21' },
  { ano: 2022, teto: 7087.22, legislacao: 'Portaria MTP 12/22' },
  { ano: 2023, teto: 7507.49, legislacao: 'Portaria MPS/MF 26/23' },
  { ano: 2024, teto: 7786.02, legislacao: 'Portaria MPS/MF 02/24' },
  { ano: 2025, teto: 8157.41, legislacao: 'Portaria MPS/MF 06/25' },
  { ano: 2026, teto: 8475.55, legislacao: 'Portaria Interministerial MPS/MF 13, de 09/01/2026' },
];

// Faixas progressivas por ano (método da parcela a deduzir). 2026 confirmado no doc.
// ATENÇÃO (V9): faixas 2021–2025 devem ser confirmadas com a Oliveto antes do go-live.
const FAIXAS_POR_ANO: Record<number, { de: number; ate: number; aliquota: number; deduzir: number }[]> = {
  2021: [
    { de: 0, ate: 1100.0, aliquota: 0.075, deduzir: 0.0 },
    { de: 1100.01, ate: 2203.48, aliquota: 0.09, deduzir: 16.5 },
    { de: 2203.49, ate: 3305.22, aliquota: 0.12, deduzir: 82.6 },
    { de: 3305.23, ate: 6433.57, aliquota: 0.14, deduzir: 148.71 },
  ],
  2026: [
    { de: 0, ate: 1621.0, aliquota: 0.075, deduzir: 0.0 },
    { de: 1621.01, ate: 2902.84, aliquota: 0.09, deduzir: 24.32 },
    { de: 2902.85, ate: 4354.27, aliquota: 0.12, deduzir: 111.4 },
    { de: 4354.28, ate: 8475.55, aliquota: 0.14, deduzir: 198.49 },
  ],
  // TODO(V9): preencher 2022, 2023, 2024, 2025 com valores oficiais antes do go-live.
};

const FLAT_ALIQUOTAS: { modalidade: Modalidade; percentual: number }[] = [
  { modalidade: Modalidade.COOPERADO, percentual: 0.2 },
  { modalidade: Modalidade.FILANTROPIA, percentual: 0.2 },
  { modalidade: Modalidade.NAO_COOPERADO, percentual: 0.11 },
  { modalidade: Modalidade.NORMAL, percentual: 0.11 },
  { modalidade: Modalidade.RPPS, percentual: 0.0 },
];

export async function seedCalculatorReference(prisma: PrismaClient): Promise<void> {
  for (const t of TETO_POR_VIGENCIA) {
    const competenciaChave = t.ano * 100 + 1; // 01/AAAA
    await prisma.teto.upsert({
      where: { competenciaChave },
      update: { teto: t.teto, legislacao: t.legislacao },
      create: {
        competenciaChave,
        vigenciaDe: new Date(Date.UTC(t.ano, 0, 1)),
        teto: t.teto,
        legislacao: t.legislacao,
      },
    });
  }

  for (const ano of Object.keys(FAIXAS_POR_ANO).map(Number)) {
    for (const m of FLAT_ALIQUOTAS) {
      await prisma.aliquota.upsert({
        where: { ano_modalidade: { ano, modalidade: m.modalidade } },
        update: { percentual: m.percentual, usaFaixas: false },
        create: { ano, modalidade: m.modalidade, percentual: m.percentual, usaFaixas: false },
      });
    }
    await prisma.aliquota.upsert({
      where: { ano_modalidade: { ano, modalidade: Modalidade.EMPREGADO_AGENTE_PUBLICO } },
      update: { percentual: 0, usaFaixas: true },
      create: { ano, modalidade: Modalidade.EMPREGADO_AGENTE_PUBLICO, percentual: 0, usaFaixas: true },
    });
    for (const f of FAIXAS_POR_ANO[ano]) {
      await prisma.faixaAgentePublico.create({
        data: { ano, salarioDe: f.de, salarioAte: f.ate, aliquota: f.aliquota, taxaDeduzir: f.deduzir },
      });
    }
  }
}
```

- [ ] **Step 2: Chamar o seed em `prisma/seed.ts`**

Importar e invocar `await seedCalculatorReference(prisma);` dentro do `main()` existente (antes do `prisma.$disconnect()`).

- [ ] **Step 3: Rodar o seed**

Run: `npx prisma db seed`
Expected: sem erro; tabelas `teto`, `aliquotas`, `faixas_agente_publico` populadas.

- [ ] **Step 4: Conferir contagem**

Run: `npx prisma studio` (ou query) — confirmar 6 tetos, alíquotas para anos com faixas, faixas 2021 e 2026 presentes.

- [ ] **Step 5: Commit**

```bash
git add prisma/seed.ts prisma/seeds/calculator-reference.seed.ts
git commit -m "feat(calculator): seed teto, aliquotas and progressive bands (2021-2026)"
```

---

## Task 4: ReferenceService — consulta de teto, alíquota e faixa

**Files:**
- Create: `src/modules/calculator/repository/reference.repository.ts`
- Create: `src/modules/calculator/service/reference.service.ts`
- Create: `src/modules/calculator/types/faixa-progressiva.type.ts`
- Create: `src/modules/calculator/enum/modalidade.enum.ts`
- Create: `src/modules/calculator/exception/competencia-sem-teto.exception.ts`
- Test: `test/modules/calculator/reference.service.spec.ts`

**Interfaces:**
- Consumes: models Prisma da Task 2; seeds da Task 3.
- Produces:
  - `consultaTeto(competenciaChave: number): Promise<number>` — maior vigência `<=` competência.
  - `faixaPara(base: number, ano: number): Promise<FaixaProgressiva>` — faixa cuja `salarioDe <= base <= salarioAte`.
  - `progressiva(base: number, ano: number): Promise<number>` — `base * aliquota - taxaDeduzir`.
  - `aliquotaFlat(modalidade: Modalidade, ano: number): Promise<number>`.
  - tipo `FaixaProgressiva = { salarioDe: number; salarioAte: number; aliquota: number; taxaDeduzir: number }`.

- [ ] **Step 1: Escrever o teste falho** (`test/modules/calculator/reference.service.spec.ts`)

```typescript
import { ReferenceService } from '@modules/calculator/service/reference.service';
import { ReferenceRepository } from '@modules/calculator/repository/reference.repository';
import { Modalidade } from '@prisma/client';

describe('ReferenceService', () => {
  let service: ReferenceService;
  let repo: jest.Mocked<ReferenceRepository>;

  beforeEach(() => {
    repo = {
      findTetoVigente: jest.fn(),
      findFaixa: jest.fn(),
    } as unknown as jest.Mocked<ReferenceRepository>;
    service = new ReferenceService(repo);
  });

  it('consultaTeto_competenciaMeio2021_retornaTeto2021', async () => {
    repo.findTetoVigente.mockResolvedValue({ teto: 6433.57 } as never);
    await expect(service.consultaTeto(202110)).resolves.toBe(6433.57);
    expect(repo.findTetoVigente).toHaveBeenCalledWith(202110);
  });

  it('progressiva_baseNaUltimaFaixa2021_aplicaMetodoDeducao', async () => {
    repo.findFaixa.mockResolvedValue({ aliquota: 0.14, taxaDeduzir: 148.71 } as never);
    // 6433.57 * 0.14 - 148.71 = 751.99
    await expect(service.progressiva(6433.57, 2021)).resolves.toBeCloseTo(751.99, 2);
  });

  it('consultaTeto_semTeto_lancaCompetenciaSemTetoException', async () => {
    repo.findTetoVigente.mockResolvedValue(null);
    await expect(service.consultaTeto(190001)).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -- reference.service.spec`
Expected: FAIL (módulos inexistentes).

- [ ] **Step 3: Criar enum e tipo**

`src/modules/calculator/enum/modalidade.enum.ts` reexporta `Modalidade` do Prisma e define `StatusPrescricional` (`NAO_PRESCRITO`/`PRESCRITO`). `faixa-progressiva.type.ts` define `FaixaProgressiva`.

- [ ] **Step 4: Implementar o repositório** (`reference.repository.ts`)

Apenas chamadas Prisma. `findTetoVigente(competenciaChave)`:

```typescript
async findTetoVigente(competenciaChave: number) {
  return this.prisma.teto.findFirst({
    where: { competenciaChave: { lte: competenciaChave } },
    orderBy: { competenciaChave: 'desc' },
  });
}
async findFaixa(base: number, ano: number) {
  return this.prisma.faixaAgentePublico.findFirst({
    where: { ano, salarioDe: { lte: base }, salarioAte: { gte: base } },
  });
}
```

- [ ] **Step 5: Implementar o service** (`reference.service.ts`)

Converter `Decimal` (Prisma) para `number` com `.toNumber()`. `consultaTeto` lança `CompetenciaSemTetoException` se `null`. `progressiva` = `base * faixa.aliquota - faixa.taxaDeduzir`.

- [ ] **Step 6: Rodar e ver passar**

Run: `npm run test -- reference.service.spec`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/modules/calculator/{enum,types,repository,service,exception} test/modules/calculator/reference.service.spec.ts
git commit -m "feat(calculator): reference service (teto lookup, progressive bands)"
```

---

## Task 5: SelicService — manutenção da série mensal, acumulação em runtime e CRON BCB 4390

**Files:**
- Create: `src/modules/calculator/repository/selic.repository.ts`
- Create: `src/modules/calculator/service/selic.service.ts`
- Create: `src/modules/calculator/constants/selic.constants.ts`
- Test: `test/modules/calculator/selic.service.spec.ts`

**Interfaces:**
- Consumes: model `Selic`; `HttpService` (fetch nativo do Node 18+ — usar `globalThis.fetch`, sem dep nova).
- Produces:
  - `selicMensal(competenciaChave: number): Promise<number>` — taxa do mês (0 + flag se faltante).
  - `selicAcumulada(competenciaC: number, mesReferenciaR: number): Promise<number>` — regra da Receita (soma de c+2 até r-1 + 1%).
  - `sincronizarSelic(dataInicial: string, dataFinal: string): Promise<number>` — busca série 4390 e faz upsert; retorna nº de meses gravados.
  - `proximoMes(chave: number): number` (helper estático exportado, reusado pelo motor).
  - CRON mensal `@Cron('0 3 5 * *')` que chama `sincronizarSelic` da janela de 5 anos + folga (idempotente — RNF10).

- [ ] **Step 1: Escrever teste falho** (`selic.service.spec.ts`)

```typescript
import { SelicService } from '@modules/calculator/service/selic.service';

describe('SelicService', () => {
  let service: SelicService;
  let repo: { findByChave: jest.Mock; upsertMany: jest.Mock; findMany: jest.Mock };

  beforeEach(() => {
    repo = { findByChave: jest.fn(), upsertMany: jest.fn(), findMany: jest.fn() };
    service = new SelicService(repo as never);
  });

  it('proximoMes_dezembro_viraJaneiroProximoAno', () => {
    expect(SelicService.proximoMes(202112)).toBe(202201);
    expect(SelicService.proximoMes(202105)).toBe(202106);
  });

  it('selicAcumulada_somaDoMesSeguinteAoRecolhimentoMais1PorCento', async () => {
    // competência 10/2021, referência 06/2026: soma 12/2021..05/2026 + 1%
    repo.findMany.mockResolvedValue([
      { competenciaChave: 202112, taxaMensal: 0.5 },
      { competenciaChave: 202201, taxaMensal: 0.5 },
    ]);
    const acum = await service.selicAcumulada(202110, 202606);
    // 0.5 + 0.5 (apenas os meses retornados) + 1.0 fixo = 2.0
    expect(acum).toBeCloseTo(2.0, 4);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -- selic.service.spec`
Expected: FAIL.

- [ ] **Step 3: Implementar `selic.constants.ts`**

```typescript
export const SELIC_SERIE_4390_URL =
  'https://api.bcb.gov.br/dados/serie/bcdata.sgs.4390/dados?formato=json';
export const SELIC_CRON_EXPRESSION = '0 3 5 * *'; // dia 5, 03:00
export const SELIC_FIXED_FINAL_PERCENT = 1.0; // +1% no mês da restituição (IN RFB 2.055/2021)
export const SELIC_JANELA_ANOS = 5;
```

- [ ] **Step 4: Implementar `selic.repository.ts`** — `findByChave`, `findMany({ gte, lt })` ordenado, `upsertMany` (loop `upsert` por `competenciaChave`).

- [ ] **Step 5: Implementar `selic.service.ts`**

`proximoMes` estático: se mês 12 → ano+1, mês 01; senão chave+1. `selicAcumulada`: começa em `proximoMes(proximoMes(competenciaC))` (c+2), busca todas as taxas `>= inicio` e `< mesReferenciaR`, soma `taxaMensal`, + `SELIC_FIXED_FINAL_PERCENT`. `sincronizarSelic`: `fetch(SELIC_SERIE_4390_URL + &dataInicial=..&dataFinal=..)`, parseia `[{ data:'dd/mm/aaaa', valor:'x,xx' }]`, converte para `{ competenciaChave, taxaMensal }`, upsert. CRON `@Cron(SELIC_CRON_EXPRESSION)` chama `sincronizarSelic` com janela de 5 anos a partir de hoje. **Degradação graciosa (RNF09):** se o fetch falhar, logar e seguir com o último dado disponível.

- [ ] **Step 6: Rodar e ver passar**

Run: `npm run test -- selic.service.spec`
Expected: PASS.

- [ ] **Step 7: Backfill manual de 5 anos** — adicionar comando npm `seed:selic` (script que instancia o service e chama `sincronizarSelic('01/01/2021', <hoje>)`) e documentar no CLAUDE.md. Rodar uma vez localmente.

- [ ] **Step 8: Commit**

```bash
git add src/modules/calculator/{constants/selic.constants.ts,repository/selic.repository.ts,service/selic.service.ts} test/modules/calculator/selic.service.spec.ts package.json
git commit -m "feat(calculator): selic service with BCB 4390 sync, runtime accumulation and CRON"
```

---

## Task 6: CalculoService — o motor (TDD com o caso Francisco)

**Files:**
- Create: `src/modules/calculator/service/calculo.service.ts`
- Create: `src/modules/calculator/types/registro-cnis.type.ts`
- Create: `src/modules/calculator/types/competencia-detalhe.type.ts`
- Create: `src/modules/calculator/types/calculo-resultado.type.ts`
- Create: `src/modules/calculator/constants/modalidade.constants.ts`
- Test: `test/modules/calculator/calculo.service.spec.ts`
- Test: `test/modules/calculator/__fixtures__/francisco-cnis.fixture.ts`

**Interfaces:**
- Consumes: `ReferenceService` (`consultaTeto`, `progressiva`), `SelicService` (`selicAcumulada`, `proximoMes`).
- Produces:
  - `RegistroCnis = { competencia: string /* 'MM/AAAA' */; cnpj: string; modalidade: Modalidade; remuneracao: number }`.
  - `CompetenciaDetalhe = { competencia: string; competenciaChave: number; inssPago: number; recMaximo: number; excesso: number; prescrito: boolean; selicAcum: number; atualizado: number }`.
  - `CalculoResultado = { totalPrincipal: number; totalAtualizadoSelic: number; totalPrescrito: number; competenciasComCredito: number; maiorExcessoMensal: number; periodoAnalisado: { inicio: string; fim: string }; modalidades: Modalidade[]; resumoPorAno: { ano: number; valorAtualizado: number; competencias: number }[]; detalhe: CompetenciaDetalhe[] }`.
  - `calcular(registros: RegistroCnis[], hoje: Date): Promise<CalculoResultado>`.
  - helpers internos: `cutoff(hoje)`, `inssDaFonte`, `recolhimentoMaximo`.

- [ ] **Step 1: Criar tipos e constantes** (`registro-cnis.type.ts`, `competencia-detalhe.type.ts`, `calculo-resultado.type.ts`, `modalidade.constants.ts` com `FORMA_TO_MODALIDADE` e `cutoff`).

- [ ] **Step 2: Escrever os testes falhos do motor** (`calculo.service.spec.ts`)

Testes unitários das funções puras + casos pontuais do doc (Seção 8.2). Mockar `ReferenceService` e `SelicService` com os valores conhecidos.

```typescript
import { CalculoService } from '@modules/calculator/service/calculo.service';
import { Modalidade } from '@prisma/client';

describe('CalculoService', () => {
  let service: CalculoService;
  let reference: { consultaTeto: jest.Mock; progressiva: jest.Mock };
  let selic: { selicAcumulada: jest.Mock };

  beforeEach(() => {
    reference = { consultaTeto: jest.fn(), progressiva: jest.fn() };
    selic = { selicAcumulada: jest.fn() };
    service = new CalculoService(reference as never, selic as never);
  });

  it('cutoff_junho2026_retorna202106', () => {
    expect(CalculoService.cutoff(new Date('2026-06-18'))).toBe(202106);
  });

  it('recolhimentoMaximo_modalidadeUnicaCooperado_igualTetoVezes20pct', () => {
    // teto 6433.57, só cooperado 80000 -> 6433.57 * 0.20 = 1286.714
    const rec = service.recolhimentoMaximo({ remEmp: 0, remCoop: 80000, remNcoop: 0 }, 6433.57, 2021);
    expect(rec).toBeCloseTo(1286.71, 2);
  });

  it('recolhimentoMaximo_misto_alocaTetoNaOrdem', () => {
    // V4 do doc: teto 2025 8157.41; coop 6000 -> 1200; ncoop usa sobra 2157.41 -> 237.32; total 1437.32
    const rec = service.recolhimentoMaximo({ remEmp: 0, remCoop: 6000, remNcoop: 9000 }, 8157.41, 2025);
    expect(rec).toBeCloseTo(1437.32, 2);
  });

  it('excessoCompetencia_10_2021_bate_doc', async () => {
    reference.consultaTeto.mockResolvedValue(6433.57);
    selic.selicAcumulada.mockResolvedValue(46.62);
    const registros = [
      // INSS pago total 1916.69 (combinação cooperado+não cooperado do extrato)
      { competencia: '10/2021', cnpj: '1', modalidade: Modalidade.COOPERADO, remuneracao: 8000 },
      { competencia: '10/2021', cnpj: '2', modalidade: Modalidade.NAO_COOPERADO, remuneracao: 4569.9 },
    ];
    const r = await service.calcular(registros, new Date('2026-06-18'));
    const d = r.detalhe.find((x) => x.competencia === '10/2021')!;
    expect(d.recMaximo).toBeCloseTo(1286.71, 2);
    expect(d.atualizado).toBeCloseTo(d.excesso * 1.4662, 2);
  });

  it('prescricao_02_2021_excessoVira0NoRestituir', async () => {
    reference.consultaTeto.mockResolvedValue(6433.57);
    selic.selicAcumulada.mockResolvedValue(50);
    const registros = [{ competencia: '02/2021', cnpj: '1', modalidade: Modalidade.COOPERADO, remuneracao: 80000 }];
    const r = await service.calcular(registros, new Date('2026-06-18'));
    const d = r.detalhe.find((x) => x.competencia === '02/2021')!;
    expect(d.prescrito).toBe(true);
    expect(r.totalPrincipal).toBe(0); // restituível 0, mas aparece no detalhe
    expect(d.excesso).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `npm run test -- calculo.service.spec`
Expected: FAIL.

- [ ] **Step 4: Implementar `calculo.service.ts`** seguindo o pseudocódigo da Seção 5 e as fórmulas da Seção 7. Pontos críticos:
  - `inssDaFonte(reg, teto, ano)`: `base = Math.min(reg.remuneracao, teto)`; FLAT por modalidade ou `reference.progressiva(base, ano)`.
  - `recolhimentoMaximo({remEmp, remCoop, remNcoop}, teto, ano)`: alocação ordenada (Emp progressiva → Coop 20% → NCoop 11%).
  - Agrupar registros por `competenciaChave`; somar `inssPagoTotal`; somar remunerações por modalidade; `excesso = Math.max(0, inssPagoTotal - recMaximo)`.
  - Prescrição via `cutoff`; `valorRestituir = (naoPrescrito && excesso>0) ? excesso : 0`; `atualizado = valorRestituir * (1 + selicAcum/100)`.
  - `totalPrescrito` = soma dos excessos das competências prescritas.
  - **Não arredondar intermediários**; arredondar só ao montar números agregados de exibição (2 casas via `Number(x.toFixed(2))` apenas nos campos do payload).

- [ ] **Step 5: Rodar e ver passar**

Run: `npm run test -- calculo.service.spec`
Expected: PASS.

- [ ] **Step 6: Teste de regressão Francisco (obrigatório, RNF14)** — criar fixture `francisco-cnis.fixture.ts` com os `RegistroCnis[]` derivados do extrato real (a equipe deve exportar os registros do CNIS real do Francisco para o fixture). Teste integrado usando `ReferenceService`/`SelicService` reais sobre um banco de teste semeado (teto + faixas + SELIC backfill), conferindo `totalPrincipal ≈ 12132.84`, `totalAtualizadoSelic ≈ 14424.63`, `competenciasComCredito === 51`, `maiorExcessoMensal ≈ 713.85`, tolerância de centavos. Marcar `it.todo` até o fixture real estar disponível e converter quando a Oliveto fornecer os registros.

- [ ] **Step 7: Commit**

```bash
git add src/modules/calculator/{types,constants/modalidade.constants.ts,service/calculo.service.ts} test/modules/calculator/calculo.service.spec.ts test/modules/calculator/__fixtures__
git commit -m "feat(calculator): calculation engine (rec. maximo, excess, prescription, SELIC update)"
```

---

## Task 7: ParserCnisService — PDF → RegistroCnis[]

**Files:**
- Create: `src/modules/calculator/service/parser-cnis.service.ts`
- Create: `src/modules/calculator/constants/parser.constants.ts`
- Create: `src/modules/calculator/exception/invalid-file.exception.ts`
- Test: `test/modules/calculator/parser-cnis.service.spec.ts`
- Test: `test/modules/calculator/__fixtures__/cnis-sample.txt` (texto extraído de um CNIS de amostra, PII censurada)

**Interfaces:**
- Consumes: `pdf-parse` (extrai texto do buffer PDF).
- Produces:
  - `extrair(buffer: Buffer): Promise<RegistroCnis[]>` — só linhas de Sequencial 9 (Contribuinte Individual).
  - `normalizarCnpj(raw: string): string` — só dígitos.
  - `normalizarForma(raw: string): Modalidade` — normaliza acento/caixa → `Modalidade` (vazio/desconhecido devolve modalidade marcada p/ revisão).

- [ ] **Step 1: Escrever testes falhos** (`parser-cnis.service.spec.ts`)

```typescript
import { ParserCnisService } from '@modules/calculator/service/parser-cnis.service';
import { Modalidade } from '@prisma/client';

describe('ParserCnisService', () => {
  const service = new ParserCnisService();

  it('normalizarCnpj_comCaracteresInvisiveis_soDigitos', () => {
    expect(service.normalizarCnpj('75.222.224/0001-47 ')).toBe('75222224000147');
    expect(service.normalizarCnpj('75.222.224')).toBe('75222224'); // truncado tolerado
  });

  it('normalizarForma_naoCooperadoComAcentoErrado_mapeiaNaoCooperado', () => {
    expect(service.normalizarForma('nao cooperado')).toBe(Modalidade.NAO_COOPERADO);
    expect(service.normalizarForma('Não Cooperado')).toBe(Modalidade.NAO_COOPERADO);
    expect(service.normalizarForma('Cooperado')).toBe(Modalidade.COOPERADO);
  });

  it('normalizarForma_vazia_marcaParaRevisao', () => {
    // modalidade desconhecida -> RPPS-equivalente 0% NÃO; usa sentinela de revisão
    expect(service.normalizarForma('')).toBe(Modalidade.RPPS); // 0% + flag tratada no motor
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -- parser-cnis.service.spec`
Expected: FAIL.

- [ ] **Step 3: Implementar `parser.constants.ts`** — regex de competência (`\d{2}/\d{4}`), Sequencial CI (`9`), mapa de normalização de Forma, `INVISIBLE_CHARS_REGEX = /[ ​‌‍﻿]/g`.

- [ ] **Step 4: Implementar `parser-cnis.service.ts`**

`extrair`: `const { text } = await pdfParse(buffer)`; quebrar por linhas; para cada linha de Sequencial 9, extrair competência/CNPJ/Forma/remuneração; aplicar `normalizarCnpj` e `normalizarForma`. **Tolerância (RNF15):** linhas não parseáveis viram registro com flag de revisão (não derrubam o parse). Remunerações com vírgula decimal BR → `parseFloat` com replace.

- [ ] **Step 5: Rodar e ver passar**

Run: `npm run test -- parser-cnis.service.spec`
Expected: PASS.

- [ ] **Step 6: Teste de extração com fixture** — alimentar `extrair` com um buffer de PDF de amostra (gerar a partir de `cnis-sample.txt` ou usar um PDF real censurado) e asseverar nº de registros e particularidades da Seção 8.3 (mesma fonte com Forma mudando ao longo do tempo; CNPJ truncado; remuneração acima do teto).

- [ ] **Step 7: Commit**

```bash
git add src/modules/calculator/{service/parser-cnis.service.ts,constants/parser.constants.ts,exception/invalid-file.exception.ts} test/modules/calculator/parser-cnis.service.spec.ts test/modules/calculator/__fixtures__
git commit -m "feat(calculator): CNIS PDF parser with CNPJ/Forma normalization"
```

---

## Task 8: Storage efêmero + fila BullMQ + orquestrador

**Files:**
- Create: `src/modules/calculator/storage/ephemeral-storage.service.ts`
- Create: `src/modules/calculator/service/calculator-orchestrator.service.ts`
- Create: `src/modules/calculator/processor/calculation.processor.ts`
- Create: `src/modules/calculator/repository/job.repository.ts`
- Test: `test/modules/calculator/calculator-orchestrator.service.spec.ts`

**Interfaces:**
- Consumes: `ParserCnisService`, `CalculoService`, `EphemeralStorageService`, `JobRepository` (Prisma `CalculationJob`).
- Produces:
  - `EphemeralStorageService`: `save(jobId, buffer): Promise<string>`, `read(path): Promise<Buffer>`, `discard(path): Promise<void>`.
  - `CalculatorOrchestratorService.processar(jobId: string, filePath: string): Promise<void>` — lê arquivo, parseia, calcula, persiste `resultado` no job, **descarta o arquivo** (LGPD), marca `CONCLUIDA` (ou `FAILED` + `erro`).
  - `CalculationProcessor` (`@Processor('calculation')`) consome jobs e chama o orchestrator.
  - nome da fila: `'calculation'`; payload do job: `{ jobId: string; filePath: string }`.

- [ ] **Step 1: Escrever teste falho do orquestrador** — mockar parser (retorna registros), calculo (retorna resultado), storage e jobRepo; asseverar que `processar` persiste o resultado, chama `storage.discard` e marca `CONCLUIDA`; em erro do parser, marca `FAILED` e ainda assim descarta o arquivo.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -- calculator-orchestrator.service.spec`
Expected: FAIL.

- [ ] **Step 3: Implementar `ephemeral-storage.service.ts`** — usa `EPHEMERAL_STORAGE_DIR`; `fs/promises`; nomes por `jobId`; `discard` apaga e loga.

- [ ] **Step 4: Implementar `job.repository.ts`** — `create`, `findById`, `markProcessing`, `markConcluida(id, resultado)`, `markFailed(id, erro)`.

- [ ] **Step 5: Implementar `calculator-orchestrator.service.ts`** — `try/finally` garantindo `storage.discard` sempre. `hoje = new Date()`.

- [ ] **Step 6: Implementar `calculation.processor.ts`** (`@Processor('calculation')`, método `@Process`/handler chamando `orchestrator.processar`).

- [ ] **Step 7: Rodar e ver passar**

Run: `npm run test -- calculator-orchestrator.service.spec`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/modules/calculator/{storage,service/calculator-orchestrator.service.ts,processor,repository/job.repository.ts} test/modules/calculator/calculator-orchestrator.service.spec.ts
git commit -m "feat(calculator): ephemeral storage, BullMQ processor and orchestrator"
```

---

## Task 9: UploadController + ResultController + CalcLeadController

**Files:**
- Create: `src/modules/calculator/resource/upload.controller.ts`
- Create: `src/modules/calculator/resource/result.controller.ts`
- Create: `src/modules/calculator/resource/calc-lead.controller.ts`
- Create: `src/modules/calculator/dto/create-calc-lead.dto.ts`
- Create: `src/modules/calculator/dto/contact-lead.dto.ts`
- Create: `src/modules/calculator/dto/result-response.dto.ts`
- Create: `src/modules/calculator/constants/calculator.constants.ts`
- Create: `src/modules/calculator/exception/job-not-found.exception.ts`
- Test: `test/modules/calculator/upload.controller.spec.ts`, `result.controller.spec.ts`, `calc-lead.controller.spec.ts`

**Interfaces:**
- Consumes: `LeadsService` (criar/enriquecer lead), `JobRepository`, BullMQ `Queue` injetada (`@InjectQueue('calculation')`), `EphemeralStorageService`.
- Produces (rotas, versionadas por path `/v1`, mínimo Richardson nível 2):
  - `POST /v1/calculadora/lead` (`@Public`, throttle strict) → cria lead (nome, telefone, consentimentoLgpd) → `{ data: { leadId }, _links }`, 201.
  - `POST /v1/calculadora/upload` (`@Public`, throttle strict, `FileInterceptor('cnis')`) → valida PDF (MIME/assinatura/tamanho), salva efêmero, cria `CalculationJob`, enfileira → `{ data: { jobId }, _links }`, 202.
  - `GET /v1/calculadora/resultado/:jobId` (`@Public`) → `{ data: { statusAnalise, ...CalculoResultado? }, _links }` (200) ou status `PROCESSING`.
  - `POST /v1/calculadora/lead/:id/contato` (`@Public`, throttle strict) → enriquece lead com agregados do resultado + aciona CTA → `{ data, _links }`, 200.

- [ ] **Step 1: Escrever testes falhos dos controllers** — `upload.controller.spec`: rejeita não-PDF (`InvalidFileException` → 400/415), aceita PDF e devolve `jobId` + status 202, enfileira job. `result.controller.spec`: job inexistente → `JobNotFoundException` (404); job `PROCESSING` → statusAnalise PROCESSING; job `CONCLUIDA` → payload completo. `calc-lead.controller.spec`: cria lead com origin `CALCULADORA_INSS` e consentimento; `/contato` chama `leadsService` com os agregados.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -- calculator`
Expected: FAIL nos novos specs.

- [ ] **Step 3: Implementar constantes e exceptions** (`calculator.constants.ts`: `CALCULATOR_ROUTES`, `CALCULATOR_ACTIONS`, `UPLOAD_LIMITS = { maxBytes: 15*1024*1024, acceptedMime: 'application/pdf', signature: '%PDF' }`).

- [ ] **Step 4: Implementar DTOs** com `class-validator` (`CreateCalcLeadRequest`: `nome` string, `telefone` string mascarável, `consentimentoLgpd` boolean `@IsBoolean()` + obrigatório `true`; `ContactLeadRequest`: `email?` opcional — V8).

- [ ] **Step 5: Implementar os três controllers** seguindo o padrão do `leads.controller.ts` (envelope `{ data, _links }`, `enrichEvent`, Swagger decorators, `@Throttle({ strict: ... })`, `@Public()`). Validação de assinatura: ler os primeiros bytes do buffer e comparar com `%PDF`; lançar `InvalidFileException` se MIME/assinatura/tamanho divergirem.

- [ ] **Step 6: Estender `LeadsService`** com `enrichWithCalculation(leadId, agregados)` (update dos campos novos do `Lead`) e `createFromCalculator({ nome, telefone, consentimentoLgpd })` (origin `CALCULADORA_INSS`). Adicionar testes ao spec do leads service (happy path + not found).

- [ ] **Step 7: Rodar e ver passar**

Run: `npm run test -- calculator && npm run test -- leads`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/modules/calculator/{resource,dto,constants/calculator.constants.ts,exception/job-not-found.exception.ts} src/modules/leads test/modules/calculator
git commit -m "feat(calculator): upload, result and calc-lead controllers + lead enrichment"
```

---

## Task 10: Wire do módulo, Swagger e E2E

**Files:**
- Create: `src/modules/calculator/calculator.module.ts`
- Modify: `src/app.module.ts` (imports)
- Test: `test/modules/calculator/calculator.e2e-spec.ts`
- Modify: `CLAUDE.md` (documentar o módulo, env vars, comandos seed:selic), `.env.example`

**Interfaces:**
- Consumes: todos os providers das tasks 4–9.
- Produces: `CalculatorModule` exportando nada (consumido só via HTTP); registra a fila BullMQ `'calculation'` e o processor.

- [ ] **Step 1: Implementar `calculator.module.ts`**

```typescript
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from '@modules/prisma/prisma.module';
import { LeadsModule } from '@modules/leads/leads.module';
// ... imports de services/controllers/repos/processor

@Module({
  imports: [PrismaModule, LeadsModule, BullModule.registerQueue({ name: 'calculation' })],
  controllers: [UploadController, ResultController, CalcLeadController],
  providers: [
    ReferenceRepository, ReferenceService,
    SelicRepository, SelicService,
    ParserCnisService, CalculoService,
    JobRepository, EphemeralStorageService,
    CalculatorOrchestratorService, CalculationProcessor,
  ],
})
export class CalculatorModule {}
```

- [ ] **Step 2: Importar `CalculatorModule` no `AppModule`** (lista de imports, após `AnalyticsModule`).

- [ ] **Step 3: Escrever E2E** (`calculator.e2e-spec.ts`) com Supertest: `POST /v1/calculadora/lead` → leadId; `POST /v1/calculadora/upload` com PDF fixture → 202 + jobId; polling `GET /v1/calculadora/resultado/:jobId` até `CONCLUIDA`; asseverar payload. Usar fila em modo síncrono/test ou processar inline.

- [ ] **Step 4: Rodar build + lint + testes + e2e**

Run: `npm run build && npm run lint && npm run test && npm run test:e2e`
Expected: tudo verde.

- [ ] **Step 5: Atualizar Swagger** — confirmar `@ApiTags('Calculadora')`, `@ApiOperation`, `@ApiCreatedResponse`/`@ApiAcceptedResponse`/`@ApiOkResponse` em todas as rotas novas; subir e checar `/docs`.

- [ ] **Step 6: Atualizar `CLAUDE.md` e `.env.example`** — nova seção do módulo Calculadora (rotas, fila, CRON, seed:selic, LGPD), Cross-service dependencies (`CalculatorOrchestrator → Parser/Calculo/Storage`, `Calc controllers → LeadsService`).

- [ ] **Step 7: Commit**

```bash
git add src/modules/calculator/calculator.module.ts src/app.module.ts test/modules/calculator/calculator.e2e-spec.ts CLAUDE.md .env.example
git commit -m "feat(calculator): wire module, swagger docs and e2e flow"
```

---

## Checklist final (CLAUDE.md — Post-Implementation)

- [ ] Unit + E2E passam; testes do motor cobrem o caso de regressão (Francisco) competência a competência.
- [ ] ESLint + Prettier sem warnings; sem `console.log`; sem `any`.
- [ ] Migration criada, aplicada e reversível; `prisma generate` rodado; índices em `competencia_chave`, `status`.
- [ ] DTOs com `class-validator`; `@Public()`/`@Roles()` corretos; rate-limit strict nas rotas públicas; envelope `{ data, _links }`.
- [ ] Casos de borda tratados: CNPJ com caracteres invisíveis, Forma vazia (flag revisão), mês sem fonte (excesso 0), competência sem teto/SELIC (estimativa sem quebrar), RPPS excluído.
- [ ] LGPD: consentimento registrado antes do upload; PDFs descartados pós-cálculo; sem dado bancário; sem PII em log (mascarar).
- [ ] SELIC: série 4390, acumulação por soma + 1% final; CRON idempotente com alerta em falha; degradação graciosa.
- [ ] Novas env vars no `.env.example` e em produção; Docker build OK; `prisma migrate deploy` OK; health 200.
- [ ] Swagger reflete as rotas novas; CLAUDE.md/CHANGELOG atualizados.

## Pendências a confirmar com a Oliveto antes do go-live (Seção 15 do doc)
V1 (excesso vs recolhimento máximo) · V2 (série 4390) · V3 (regra de acumulação + data de referência) · V4 (ordem de alocação + caso misto real) · V7 (mostrar prescritas) · V8 (coleta de e-mail) · V9 (tabela oficial de teto/faixas 2021–2025 — completar o seed). DIRF e PERDCOMP ficam para a Fase 2.

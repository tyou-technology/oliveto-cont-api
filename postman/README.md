# Postman — Oliveto API

Coleção e environments para testar a API (foco na **Calculadora INSS**), com automação de autenticação e encadeamento do fluxo.

## Arquivos
- `Oliveto-API.postman_collection.json` — coleção (Auth, Calculadora INSS, Admin & conteúdo).
- `Oliveto-Local.postman_environment.json` — ambiente local (`http://localhost:8080/api`).
- `Oliveto-Production.postman_environment.json` — ambiente de produção (ajuste `baseUrl`).

## Importar
No Postman: **Import** → arraste os 3 arquivos. Selecione o environment **Oliveto - Local** no canto superior direito.

> A `baseUrl` assume `PORT=8080` (valor do `.env.example`). Ajuste se sua porta for outra.

## Automação já incluída
- **Auth**: `Login`/`Register`/`Refresh` salvam o `accessToken` em `{{accessToken}}` automaticamente (script em *Tests*). Os demais requests herdam `Authorization: Bearer {{accessToken}}` da coleção.
- **Refresh token**: vem como cookie HttpOnly (`refresh_token`); o *cookie jar* do Postman reenvia sozinho em `POST /auth/refresh`. Não precisa copiar nada.
- **Calculadora**: o fluxo salva `calc_lead_id` (passo 1) e `job_id` (passo 2) em variáveis de ambiente, usados automaticamente nos passos seguintes.

## Fluxo da Calculadora (passo a passo)
1. **1 · Criar lead (LGPD)** — cria o lead (consentimento obrigatório) → salva `calc_lead_id`.
2. **2 · Upload CNIS** — em *Body → form-data*, selecione o PDF no campo **`cnis`** → salva `job_id` (HTTP 202, processamento assíncrono).
3. **3 · Consultar resultado** — repita até `statusAnalise = CONCLUIDA`. No **Collection Runner** com *Delay* ~1500 ms, ele faz **polling automático** (até `poll_max` tentativas).
4. **4 · Contato** — enriquece o lead com os agregados do cálculo + e-mail (`{{contact_email}}`).

## Rodar tudo de uma vez (Collection Runner)
**Runner** → selecione a pasta *Calculadora INSS* → *Delay* `1500` ms → *Run*. Lembre de selecionar o arquivo CNIS no passo 2 antes (o Runner usa o arquivo já anexado à request).

## Variáveis de ambiente
| Variável | Uso |
|---|---|
| `baseUrl` | base da API, ex. `http://localhost:8080/api` |
| `email`, `password` | credenciais para `Login`/`Register` |
| `accessToken` | preenchido automaticamente pelo login |
| `calc_lead_id`, `job_id` | preenchidos automaticamente pelo fluxo da calculadora |
| `contact_email` | e-mail enviado no passo 4 |
| `poll_max`, `poll_count` | controle do polling automático do resultado |

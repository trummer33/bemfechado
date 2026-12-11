# Caixa Recuperado: pacote final integrado

Projeto Next.js único que junta as entregas dos 5 agentes na arquitetura do Agente 1.
Gerado em 04/12/2026 (horário de Campo Grande). Tudo abaixo compila: `npm run lint`,
`npx tsc --noEmit` e `npm run build` passam sem nenhum erro ou aviso.

## Como rodar (PowerShell 5.1, só `;`, nunca `&&`)

```powershell
Set-Location $HOME\Documents; Expand-Archive .\caixa-recuperado-final.zip -DestinationPath . -Force; Set-Location .\caixa-recuperado; npm install
```

1. No Supabase, em **SQL Editor**, rode `supabase/migrations/0001_schema.sql`.
2. Crie o `.env.local` e preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   (salve como UTF-8 sem BOM):

```powershell
Copy-Item .env.example .env.local; notepad .env.local
```

3. Suba e crie sua conta em http://localhost:3000/login (o banco cria a empresa sozinho).
   Para ter os 8 orçamentos de exemplo, rode `supabase/seed.sql` depois de criar a conta.

```powershell
npm run dev
```

4. Antes de publicar: `npm run lint; npm run typecheck; npm run build`. O passo a passo de
   GitHub, Vercel e webhook está no `README.md`.

Sem as variáveis do Supabase, `/dashboard` abre em **modo demonstração** (faixa amarela).
Sem `XAI_API_KEY`, a IA responde com modelos prontos.

## De onde veio cada arquivo

| Arquivo | Origem | O que mudou na integração |
| --- | --- | --- |
| `supabase/migrations/0001_schema.sql` | Agente 1 | Status com os ids do dashboard; plano `multi_loja`; coluna `fechado_em` + trigger `set_fechado_em`; índices por `cliente_whatsapp` e `fechado_em` |
| `supabase/seed.sql` | Agente 1 | Status renomeados; `fechado_em` = último contato nos fechados |
| `types/database.ts` | Agente 1 | Mesmas mudanças do SQL (enum de status, `multi_loja`, `fechado_em`) |
| `app/api/gerar-followup/route.ts` | Agente 2 | `nome_empresa` opcional; exige login; devolve também `opcoes` e `fonte`; sem chave usa modelos prontos; tipo de saída movido para `lib/types.ts` |
| `app/api/webhook/whatsapp/route.ts` | Agente 2 | Ajustado ao schema do Agente 1 (veja "Reconciliações"); segredo `WEBHOOK_SECRET` |
| `lib/whatsapp.ts` | Agente 2 | Sem mudanças |
| `lib/supabase/admin.ts` | Agente 2 | Tipado com `Database`; usa `NEXT_PUBLIC_SUPABASE_URL` |
| `app/dashboard/page.tsx` | Agente 3 | Lê e grava no Supabase via `lib/orcamentos.ts`; colunas do Agente 1; botão Sair; faixa de modo demonstração; corrigido estouro lateral no celular |
| `components/NovoOrcamentoModal.tsx` | Agente 3 | Devolve as colunas do banco; os chips gravam o enum de objeção |
| `components/FollowUpDrawer.tsx` | Agente 3 | Envia o contrato do Agente 2; link via `lib/whatsapp.ts`; mostra o erro da API |
| `lib/format.ts`, `lib/followup.ts` | Agente 3 | `toWaMeNumber` removido (duplicava `lib/whatsapp.ts`) |
| `lib/types.ts` | Agente 3 | Reescrito em cima de `types/database.ts`: rótulos de status e objeção, contratos da API |
| `lib/demo.ts` | Agente 3 (ideia) | Modo demonstração em localStorage com os 8 orçamentos do seed do Agente 1 (substitui `lib/seed.ts` e `lib/storage.ts`) |
| `app/page.tsx` | Agente 4 | Imports movidos; link "Entrar" para `/login` |
| `components/landing/*.tsx` | Agente 4 | Movidos de `app/components`; `PedidoTeste` agora leva para o cadastro real |
| `lib/landing/calculos.ts`, `lib/landing/planos.ts` | Agente 4 | Movidos de `app/lib`; id `multi` virou `multi_loja` |
| `app/layout.tsx`, `app/icon.svg` | Agente 4 | `LayoutProps` (tipo do Next 16) trocado por `{ children }` |
| `app/globals.css` | Agentes 4 + 3 | Tema claro da landing (Tailwind 4) + tema escuro do dashboard na classe `.tema-escuro` |
| `.env.example` | Agentes 2 + 5 | Nomes unificados: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Agente 5), `SUPABASE_SERVICE_ROLE_KEY`, `XAI_API_KEY`, `EVOLUTION_*`, `WEBHOOK_SECRET` |
| `lib/supabase/client.ts`, `server.ts`, `middleware.ts`, `env.ts`, `middleware.ts` (raiz) | Integração | `@supabase/ssr` 0.12 (`getAll`/`setAll`, `getClaims`); protege `/dashboard` |
| `lib/orcamentos.ts` | Integração | Acesso a dados do dashboard (empresa via `usuarios_empresa`, RLS) |
| `app/login/*`, `app/auth/confirm/route.ts` | Integração | Login mínimo e confirmação de e-mail |
| `supabase/tests/*` | Integração | Stub do `auth` e teste do trigger + RLS |
| `package.json`, `tsconfig.json`, `.eslintrc.json`, `postcss.config.mjs`, `next.config.ts`, `README.md`, `scripts/*` | Integração | Next 15.5, React 19, Tailwind 4, ESLint 8 |

## Reconciliações (o que estava diferente entre os agentes)

- **Status (um só em todo o projeto):** `aguardando`, `followup_enviado`, `em_negociacao`,
  `recuperado`, `perdido`, com os rótulos Aguardando, Follow-up Enviado, Em Negociação,
  Recuperado e Perdido. O "Todos" é só filtro. Agente 1 usava `novo`/`em_followup`/`respondeu`;
  o Agente 2 começou com `"Em Negociação"`, `"Ganho"` e `"Cancelado"`. O mesmo enum vale no SQL,
  nos tipos, no dashboard e no webhook.
- **Campos do orçamento (Agente 3 para Agente 1):** `cliente` → `cliente_nome`,
  `whatsapp` → `cliente_whatsapp` (gravado com 55), `item` → `item_orcado`,
  `criadoEm` → `created_at`, `ultimoContatoEm` → `ultimo_contato` (se estiver vazio, usa `created_at`),
  `fechadoEm` → `fechado_em` (coluna nova, preenchida por trigger).
- **Objeção:** texto livre (Agente 3) virou o enum do Agente 1. Achou caro = `preco`,
  Vai ver com sócio/esposa = `pensando`, Cotando concorrente = `concorrencia`,
  Sem resposta = `sem_resposta`. `prazo` e `outro` aparecem como Prazo de entrega e Outro motivo.
- **Contrato da IA:** o drawer mandava `{cliente, item, tempoParadoHoras, status}`. Agora manda
  `{cliente_nome, item_orcado, valor, objecao, horas_sem_resposta, nome_empresa}` (Agente 2) e lê
  `opcoes` (Curta e direta, Quebra de objeção, Última chamada).
- **Webhook (Agente 2 para o schema do Agente 1):** `ultima_resposta_em` → `ultimo_contato`;
  `ultima_mensagem_cliente` → `followups_log.resposta_cliente` (no último follow-up);
  a tabela `disparos_agendados` saiu, e pausar a régua agora é `proximo_followup = null`;
  a coluna `instancia_whatsapp` saiu, e o isolamento entre lojas usa `empresas.whatsapp_comercial`
  com o número conectado (`sender` na Evolution, `connectedPhone` na Z-API); `updated_at` saiu.
  A migration `0002_whatsapp_followup.sql` do Agente 2 não é mais necessária.
- **Variáveis:** `SUPABASE_URL` → `NEXT_PUBLIC_SUPABASE_URL`; `WHATSAPP_WEBHOOK_SECRET` → `WEBHOOK_SECRET`.
- **Planos:** a landing tem Starter, Pro e Multi-Loja; o enum `plano_empresa` ganhou `multi_loja` (o `gratis` continua).
- **Versões:** o Agente 3 usava Tailwind 3 e o Agente 4 usava Next 16 + Tailwind 4. Fiquei com
  Next 15.5 (o `middleware.ts` continua com esse nome) e Tailwind 4 para todo mundo.
  `lucide-react` 0.468 tem todos os ícones usados.
- **Pasta `src/`:** a árvore do Agente 1 não usa `src/`; o guia do Agente 5 usava `--src-dir`.
  Fiquei sem `src/`, e o `@/*` aponta para a raiz.

## Testes feitos

- `npm run lint`: 0 erros e 0 avisos. `npx tsc --noEmit`: limpo. `npm run build`: passa (8 rotas + middleware).
- SQL no Postgres 17 local, com stub do `auth`: a migration roda 2 vezes sem erro. Passaram 8 verificações:
  - o cadastro cria a empresa e o dono;
  - o seed entra;
  - cada empresa só vê os próprios dados;
  - uma empresa não consegue gravar, alterar, apagar nem entrar na outra;
  - `fechado_em` é preenchido sozinho;
  - status fora do enum é recusado;
  - `anon` não acessa nada;
  - o último dono não pode ser removido.

  Detalhes em `supabase/tests/resultado-local.txt`.
- Webhook contra o mesmo banco (PostgREST local): uma resposta do cliente, mesmo vinda sem o 9º dígito,
  levou o orçamento da loja certa para Em Negociação, pausou a régua e gravou a resposta. O mesmo
  número em outra empresa ficou como estava.
- Navegador: `/` e `/dashboard` no computador e no celular sem erro no console. No modo demonstração,
  o cadastro rápido e a "Venda Fechada" atualizam a Receita Recuperada.
- Com Supabase configurado e sem login: `/dashboard` redireciona para `/login` e
  `/api/gerar-followup` responde 401.

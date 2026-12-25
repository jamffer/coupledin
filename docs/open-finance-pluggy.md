# Open Finance (Pluggy): como está e como ligar

**Escrito em:** 25/12/2026 · **Por:** Tech Lead · Branch `claude/pluggy-connect` (não integrado na `main`)

Tudo fica **desligado** até o fundador ligar as chaves abaixo. Nada foi aplicado no Supabase real,
nenhuma variável foi mudada na Vercel e nenhum webhook foi cadastrado na Pluggy.

## O que existe no código
| Parte | Onde | O que faz |
|---|---|---|
| Token de conexão | `src/lib/pluggy/pluggy.functions.ts` (`createPluggyConnectToken`) | Função de servidor por POST, exige login. Usa o usuário da sessão como `options.clientUserId`. Recusa sem `PLUGGY_ENABLED=true` ou sem espaço do casal. |
| Registro do item | `registerPluggyItem` (mesmo arquivo) | Recebe só o id do item. O servidor relê o item na Pluggy e só grava se o `clientUserId` for o de quem está logado. |
| Webhook | `src/routes/api/pluggy/webhook.ts` e `src/lib/pluggy/webhook.server.ts` | Autentica, responde 200 na hora e processa depois (`waitUntil` da Vercel). Relê o item na Pluggy e atualiza a tabela. Não registra o conteúdo no log. |
| Tabela | `supabase/migrations/20261228110000_pluggy_items.sql` | `pluggy_items`: id do item, banco, situação. O casal só lê (RLS); só o servidor grava. Sem dados bancários. |
| Tela | `src/components/open-finance-card.tsx`, em Configurações | Botão "Conectar banco" e lista das conexões. Só aparece com `VITE_ENABLE_OPEN_FINANCE=true`. |

Eventos tratados: `item/created`, `item/updated`, `item/error`, `item/deleted`, `item/waiting_user_input`,
`item/waiting_user_action`, `item/login_succeeded`. Os outros recebem 200 e são ignorados.
Ainda **não** importamos contas nem transações.

## Webhook
- Caminho: `/api/pluggy/webhook` (só POST).
- URL em produção: **`https://coupledin.site/api/pluggy/webhook`**. Use o domínio sem `www`:
  `www.coupledin.site` redireciona (307) e a Pluggy conta redirecionamento como falha.
- Cadastro: só pelo painel da Pluggy (Applications → Configure → Webhooks); a API devolve 403.
  Evento: `all` (ou os de item acima).
- Autenticação (escolha uma):
  1. **Recomendada:** gerar o *signing secret* no painel (Webhooks). A Pluggy manda
     `X-Pluggy-Signature`; o app confere com `PLUGGY_WEBHOOK_SIGNING_SECRET`.
  2. Alternativa: no cadastro do webhook, adicionar o cabeçalho `x-coupledin-webhook-secret` com um
     valor longo e aleatório, igual a `PLUGGY_WEBHOOK_HEADER_SECRET`.
  Com a assinatura configurada, o cabeçalho sozinho não basta. Sem nenhum dos dois, o webhook
  responde 503 a tudo.
- Fonte: https://docs.pluggy.ai/docs/webhooks e https://docs.pluggy.ai/en/reference/webhooks
  (lidas em 25/12/2026): resposta 2XX em até 10 s, até 3 tentativas, sem `localhost`.

## Variáveis de ambiente (Vercel → Settings → Environment Variables)
| Variável | Onde | Valor |
|---|---|---|
| `PLUGGY_CLIENT_ID` | servidor | do painel da Pluggy |
| `PLUGGY_CLIENT_SECRET` | servidor | do painel da Pluggy |
| `PLUGGY_ENABLED` | servidor | `true` para ligar; qualquer outro valor desliga |
| `PLUGGY_WEBHOOK_SIGNING_SECRET` | servidor | `whsec_...` do painel (opção 1) |
| `PLUGGY_WEBHOOK_SIGNING_SECRET_OLD` | servidor | só durante a troca do segredo |
| `PLUGGY_WEBHOOK_HEADER_SECRET` | servidor | só se usar a opção 2 |
| `PLUGGY_INCLUDE_SANDBOX` | servidor | opcional; `true` mostra o banco de teste também em produção |
| `VITE_ENABLE_OPEN_FINANCE` | navegador | `true` mostra o cartão em Configurações (exige novo deploy) |
| `SUPABASE_URL` | servidor | endereço do projeto Supabase (o mesmo do login) |
| `SUPABASE_SERVICE_ROLE_KEY` | servidor | chave de serviço (`service_role`) do Supabase. **O Open Finance é o primeiro uso dela no app**: precisa ser criada na Vercel, só no servidor. Com ela o servidor lê o casal do perfil e grava `pluggy_items` |

## Quando "Conectar banco" falha
O log da Vercel registra uma linha sem segredos nem dados pessoais. Procure por
`[pluggy] falha ao conectar` (tela) ou `[pluggy] falha ao processar` (webhook). Exemplo:
`[pluggy] falha ao conectar: etapa=perfil motivo=db_key_invalid status=401`

| motivo | o que a tela mostra | o que fazer |
|---|---|---|
| `db_key_missing` / `db_url_missing` | servidor sem a chave (ou o endereço) do banco | criar `SUPABASE_SERVICE_ROLE_KEY` (ou `SUPABASE_URL`) na Vercel e refazer o deploy |
| `db_key_invalid` | chave do banco inválida | conferir se é a chave `service_role` do mesmo projeto, sem espaços |
| `db_error` | banco recusou a operação | ver `codigo=` (código do Postgres/PostgREST); `42P01` = tabela não existe (migração não aplicada) |
| `not_configured` | Open Finance não configurado (variável Pluggy) | criar a variável indicada em `variavel=` |
| `pluggy_auth` | Pluggy recusou as credenciais | conferir `PLUGGY_CLIENT_ID`/`PLUGGY_CLIENT_SECRET` (ou IP bloqueado, ver `codigo=`) |
| `upstream` | não foi possível falar com a Pluggy | instabilidade ou erro da Pluggy; ver `status=`/`codigo=` |
| `unexpected` | mensagem genérica | ver `erro=` (tipo do erro) e a `etapa=` |

Etapas: `perfil` (ler o casal), `cliente_pluggy` (credenciais), `token` (token do widget),
`item` (ler a conexão na Pluggy), `gravacao` (gravar `pluggy_items`), `exclusao` (webhook de exclusão).

Sem `PLUGGY_INCLUDE_SANDBOX`, o banco de teste aparece em preview e no computador, e fica escondido
em produção. Usuário de teste da Pluggy: `user-ok`, senha `password-ok`, código `123456`
(https://docs.pluggy.ai/en/docs/guides/sandbox).

## Para ligar (precisa do ok do fundador)
1. Aplicar a migração `20261228110000_pluggy_items` no Supabase.
2. Configurar as variáveis acima (começar por um preview, com o banco de teste).
3. Cadastrar o webhook no painel da Pluggy, com a autenticação escolhida.
4. Testar pela tela: Configurações → Conectar banco → Pluggy Bank.

## Custos (fonte: https://www.pluggy.ai/precos, lida em 25/12/2026)
- Dados: "a partir de R$ 2.500/mês com até 500 conexões ativas"; acima disso, cobrança por requisição.
- Teste grátis de 15 dias, sem cartão.
- Preço por conexão: **não publicado**. Precisa de cotação.
- Pela regra do `AGENTS.md`, isso só faz sentido com receita que cubra o mínimo mensal.

## O que ficou de fora
- Importar contas, saldos e transações do item (só guardamos a conexão).
- Reconectar um item com erro (`updateItem` no widget) e apagar uma conexão pela tela.
- `oauthRedirectUri` para bancos com OAuth em celular.
- Teste do fluxo completo na tela com o banco de teste: precisa da migração aplicada num Supabase
  e do webhook cadastrado numa URL pública.

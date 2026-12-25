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
`item/waiting_user_action`, `item/login_succeeded`, `transactions/created`, `transactions/updated`. Os outros recebem 200 e são ignorados.
Com o item em `UPDATED`, o servidor lê contas, saldos, cartões (limite, disponível, fechamento e
vencimento) e investimentos e grava em `pluggy_accounts` e `pluggy_investments` (migração
`20261229110000_pluggy_contas_investimentos`). O casal só lê; só o servidor grava. Uma leitura vazia
nunca apaga o que já existia. Do número da conta guardamos só os 4 últimos dígitos.
O botão **Atualizar** (cartão em Configurações) chama `refreshPluggyData`: relê todas as conexões do
casal, no máximo uma vez por minuto. A tela de Investimentos mostra a seção "Do banco (Open Finance)",
separada da carteira manual para não contar duas vezes.

### Lançamentos na fila Revisar
Migração `20261229120000_pluggy_lancamentos`. A cada leitura (cadastro, webhook
`transactions/created`/`transactions/updated` e botão Atualizar), o servidor busca os últimos 45 dias
de cada conta e cartão e grava os lançamentos **compensados** em `import_items` (a fila Revisar),
em nome do dono da conexão. Nada conta antes de alguém do casal confirmar.
- **Sem duplicata:** `external_id = 'pluggy:<id da Pluggy>'`; o banco recusa o mesmo id duas vezes na
  fila e nos lançamentos. Item ignorado não volta. Pendentes no banco ficam de fora até compensar.
- **Sinal** (fonte: https://docs.pluggy.ai/docs/transactions): no cartão, valor positivo é compra e
  negativo é pagamento ou crédito; na conta, o campo `type` diz a direção.
- **Dica do banco (R10):** pela categoria da Pluggy ("Credit card payment", "Same person transfer",
  "Investments" e filhas) ou pela operação (`PAGAMENTO_FATURA`, `RESGATE_APLIC_FINANCEIRA`), a tela
  sugere ignorar pagamento de fatura, transferência entre contas próprias e investimento. O pagamento
  de uma fatura que não está no app pode ser confirmado como gasto único. A Pluggy não publica os ids
  das categorias, por isso a regra usa os nomes.
- **Cartão (R9):** em Cartões, cada cartão do banco é ligado a um cartão do app
  (`link_pluggy_card`, só o próprio casal). Sem a ligação, a compra não confirma (tela e banco
  recusam), porque o mês da fatura vem do fechamento do cartão do app. Lançamento confirmado fica com
  origem `open_finance`.
- **Entrada no cartão (R10, R11):** pagamento da fatura ou estorno no cartão, venha do banco ou de
  extrato, **não confirma** (tela e `confirm_import_items` recusam): só ignorar. Como gasto contaria a
  fatura duas vezes ou o estorno como compra. Até existir o estorno de verdade (abater a compra), o
  estorno também fica de fora.
- Uma falha ao ler lançamentos não desfaz contas, saldos nem a conexão: vai para o log como
  `[pluggy] falha ao ler lançamentos: etapa=lancamentos ...`, o "Atualizar" avisa qual banco ficou sem
  lançamentos, e a próxima atualização tenta de novo.
- **Repetidos entre fontes:** o primeiro "Atualizar" traz 45 dias. O que já foi lançado à mão ou
  importado por arquivo aparece de novo na fila: ignore lá. Transferência entre os parceiros ainda não
  vai para o acerto (R18): ignore as duas pontas.

## Uso pessoal grátis (Meu Pluggy)
Fonte: https://docs.pluggy.ai/pt/docs/guides/meu-pluggy-personal-use (lida em 25/12/2026).
- A doc diz que é grátis "para ler os seus próprios dados, para uso pessoal. Usar dados de outras
  pessoas ou para fins comerciais exige um plano pago da Pluggy". Por isso **cada pessoa usa a própria
  credencial**: o fundador a dele, a namorada a dela.
- Cada um, em https://meu.pluggy.ai (Pluggy Passport): conecta os bancos, abre **Acesso à API**,
  escolhe as conexões e clica **Criar acesso**. Recebe Client ID e Client Secret (o secret só aparece
  uma vez) e copia o id de cada conexão em **Conexões na API**.
- Esse acesso não lista conexões sozinho (a doc diz que `GET /items` volta vazio), por isso o id
  de cada conexão vai na variável abaixo.
- A autorização vale 1 ano. Depois disso a conexão fica `LOGIN_ERROR` e é preciso renovar no Meu Pluggy.
- São sempre dados reais (não é o banco de teste).
- **Não está na doc:** se o acesso pessoal manda webhook, limite de conexões e se o conector
  "MeuPluggy" aparece no nosso widget. Por isso o caminho principal é o botão **Atualizar**. Não
  inventamos limites nem preços.

Variáveis (servidor, Vercel), até 4 pessoas (`N` = 1 a 4):
| Variável | Valor |
|---|---|
| `PLUGGY_PERSONAL_N_USER_ID` | id da pessoa no app (`select id, email from auth.users;` no SQL Editor) |
| `PLUGGY_PERSONAL_N_CLIENT_ID` | Client ID do Meu Pluggy dessa pessoa |
| `PLUGGY_PERSONAL_N_CLIENT_SECRET` | Client Secret do Meu Pluggy dessa pessoa |
| `PLUGGY_PERSONAL_N_ITEM_IDS` | ids das conexões, separados por vírgula |

O dono da conexão vem dessa configuração, não da tela. A conexão só aparece para o casal da pessoa.
Com só as variáveis pessoais (sem `PLUGGY_CLIENT_ID`), o botão Atualizar funciona e o "Conectar banco"
pelo widget fica indisponível. Uma entrada incompleta é ignorada e o log diz só o nome da variável que
falta.

### Ordem para ligar (fundador)
1. Rodar o SQL (`pluggy-dados.sql`, as migrations `20261229110000` e `20261229120000`) **antes** de
   mergear. Sem ele, as telas novas não acham as tabelas e a Revisar quebra, inclusive para extratos.
2. Apagar a conexão do banco de teste, se houver, **antes do primeiro "Atualizar"**. O botão relê todas
   as conexões do casal, e o banco de teste traria saldos e lançamentos falsos. No SQL Editor:
   `select id, connector_name, item_id, status from public.pluggy_items;` e depois, só na linha do banco
   de teste (Pluggy Bank / sandbox), `delete from public.pluggy_items where id = '<id da linha>';`.
   Apaga junto as contas e os investimentos dela.
3. **Conta conjunta em um só Meu Pluggy.** Se as duas pessoas conectarem a mesma conta, o saldo e os
   lançamentos aparecem em dobro.
4. Variáveis na Vercel marcadas como **Sensitive**, nunca com prefixo `VITE_` (esse prefixo vai para o
   navegador). Depois, redeploy.
5. Mergear os PRs, todos com base `main`, na ordem #14, #17, #18.
6. "Atualizar" só diz "atualizado" quando leu todas as conexões. Se um banco pedir novo login, o aviso
   diz qual: renove a conexão no Meu Pluggy e toque em Atualizar de novo.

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
`[pluggy] falha ao conectar` (tela), `[pluggy] falha ao atualizar` (botão Atualizar) ou
`[pluggy] falha ao processar` (webhook). Exemplo:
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
`item` (ler a conexão na Pluggy), `contas`, `investimentos`, `gravacao` (gravar `pluggy_items`), `exclusao` (webhook de exclusão).

Sem `PLUGGY_INCLUDE_SANDBOX`, o banco de teste aparece em preview e no computador, e fica escondido
em produção. Usuário de teste da Pluggy: `user-ok`, senha `password-ok`, código `123456`
(https://docs.pluggy.ai/en/docs/guides/sandbox).

## Para ligar (precisa do ok do fundador)
1. Aplicar as migrações `20261228110000_pluggy_items`, `20261229110000_pluggy_contas_investimentos`
   e `20261229120000_pluggy_lancamentos`.
2. Configurar as variáveis acima (começar por um preview, com o banco de teste).
3. Cadastrar o webhook no painel da Pluggy, com a autenticação escolhida.
4. Testar pela tela: Configurações → Conectar banco → Pluggy Bank.

## Custos (fonte: https://www.pluggy.ai/precos, lida em 25/12/2026)
- Dados: "a partir de R$ 2.500/mês com até 500 conexões ativas"; acima disso, cobrança por requisição.
- Teste grátis de 15 dias, sem cartão.
- Preço por conexão: **não publicado**. Precisa de cotação.
- Pela regra do `AGENTS.md`, isso só faz sentido com receita que cubra o mínimo mensal.

## O que ficou de fora
- Mês da fatura pelo vencimento (R9, regra nova [N]): o app e a fila ainda usam o mês do fechamento.
- Parcelas: cada parcela vem como lançamento próprio da Pluggy; não juntamos com compras parceladas
  lançadas à mão (pode haver duplicata se o casal lançou a compra manualmente antes).
- Reconectar um item com erro (`updateItem` no widget) e apagar uma conexão pela tela.
- `oauthRedirectUri` para bancos com OAuth em celular.
- Teste do fluxo completo na tela com o banco de teste: precisa da migração aplicada num Supabase
  e do webhook cadastrado numa URL pública.

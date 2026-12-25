# Estado atual do CoupleDin

**Atualizado em:** 25/12/2026 · **Por:** Dev 2 (main com O Combinado juntada no Open Finance com a Pluggy, as duas chaves desligadas)

Leia este arquivo antes de começar. Ao terminar uma entrega, atualize-o.

## Onde estamos
1. **Estratégia definida.** As decisões estão em `AGENTS.md`.
2. **Regras do Combinado aprovadas** pelo fundador: `docs/regras-do-combinado.md` (22 regras, 7 exemplos).
3. **Entrega Base concluída**, com o plano em `docs/superpowers/plans/2026-12-25-base-rendas-e-aportes.md`:
   - As rendas e a forma de divisão passam a ser salvas, e os dois parceiros veem os mesmos valores.
     O app avisa quando a gravação falha.
   - O aporte em meta funciona, fica registrado em `goal_contributions` (quem, quanto, quando) e não
     altera o saldo.
   - Editar uma meta não apaga mais os aportes do parceiro.
   - A renda do parceiro só pode ser preenchida depois que ele entra no espaço. Até as duas rendas
     serem informadas, o acerto divide meio a meio.
   - Testes: 76 do app e 2 roteiros de permissão do banco, todos passando. O build funciona.
   - **Banco real (Supabase `lmagmbrbgjxqogwqfres`):** as migrações `20261226120000_couple_settings_access`
     e `20261226130000_goal_contributions` já foram aplicadas, e os testes de permissão passaram lá,
     sem deixar dados.

## Pendências da Base
- [ ] Teste pela tela do app com duas contas de teste (rendas, aporte, bloqueios). Ainda não foi feito.
- [x] Integrado na `main` em 25/12/2026, com aprovação do fundador.
- [ ] Verificar se a Vercel publica a `main` automaticamente.

## Decisões em aberto, a resolver antes do Fechamento do mês
- Como desfazer um aporte digitado errado: hoje o registro não pode ser alterado nem apagado.
- Se a configuração do casal não carrega, o botão "Salvar" fica desabilitado sem explicar o motivo.
- Uma renda salva como zero é aceita: na divisão proporcional, a outra pessoa assume 100%.

## Em andamento: mobile, 1ª entrega (itens 1 a 5 de `mobile-diagnostico.md`)
Branch `claude/mobile-entrega-1`, criado a partir de `claude/combinado-reembolso` (PR #12). Ordem de
merge: PR #12 primeiro, depois este. Sem mudança de regra, banco ou campos gravados; chave do Combinado
continua desligada.
- Botão redondo "+" (só no celular) abre "Novo Lançamento"; antes o "+" abria Editar Perfil.
- Modal vira painel de baixo no celular, com rolagem, valor no topo (teclado numérico, aceita "12,50")
  e botão de salvar fixo no rodapé.
- Botões e campos com pelo menos 44px de altura no celular; textos de 9 e 10px passam a 12px no
  celular; cinza do texto secundário ficou mais escuro (vale também no computador).
- Início no celular: Saldo Total em destaque, cartões menores, últimos lançamentos antes do gráfico.
- Barra inferior: Início, Gastos, Cartões, Metas e Mais (abre o menu lateral). Saiu o botão de menu
  do topo.
- Não visto: teclado real de iPhone/Android, tema escuro, Relatórios/Investimentos/Configurações no
  celular, telas com o Combinado ligado. O interruptor "Repetir todo mês" ainda tem 36x20px.

## Em andamento: entrega "O Combinado"
Objetivo: a tela inicial mostra o **livre de cada um**. Plano: `docs/superpowers/plans/2026-12-25-o-combinado.md`.
Branch `claude/o-combinado`. O PR #6 levou para a `main` o trabalho até as Tasks 2 e 3 (commit
`97d0278`); o que veio depois está só no branch.
- [x] Tasks 0 e 1: cálculo puro em `src/lib/combinado`, com as correções do QA (mês e data validados).
- [x] Task 2: tabela `couple_plans` (proposta e aceite pelo parceiro) e `couples.created_by`.
- [x] Task 3: parte, dono e parcela de cada lançamento, com preenchimento dos antigos.
- [x] Revisão do QA das Tasks 2 e 3 (`revisao-qa-tasks-2-3-combinado.md`):
  - Gasto pessoal sempre com dono do casal (`20261227140000`). Dono que sai do casal deixa o gasto
    "para revisar" em vez de quebrar a tela; a tela também limpa antes do cálculo (`sanitizeEntries`).
  - O banco preenche parte, dono e parcela dos lançamentos das telas antigas, da importação e das
    recorrências (`20261227150000`). `backfill_transaction_parts()` pode rodar de novo antes de ligar a chave.
  - Erros do banco em português (`translateCombinadoError`), também no modal de lançamento.
  - Mês atual calculado no fuso de Brasília também na tela (`monthInSaoPaulo`).
  - Hook `use-couple-plan`: plano do mês por `get_couple_plan_for_month`, próximo plano à parte,
    proposta vencida pode ser reenviada ou dispensada.
- [x] Task 4, atrás da chave `VITE_ENABLE_COMBINADO` (desligada nos testes e em produção):
  - Tela `/combinado` (rendas, as três formas com o livre de cada um, as partes, R6 e renda zero com
    confirmação) e aviso de proposta na tela inicial (Aceitar / Recusar, reenviar ou dispensar a vencida).
  - Lançamento pergunta "Do casal ou seu?" (Conta fixa / Dia a dia, ou de quem é) e grava `part`,
    `owner_id` e `division` para as telas antigas. Com a chave desligada, o modal fica como antes.
  - Configurações: cartão "Nosso combinado" com o modelo ativo e o botão para `/combinado`.
- [~] Task 5, primeira versão atrás da chave (`HomeCombinado` em `src/routes/index.tsx`):
  - `use-combinado(month)` lê plano, lançamentos, cartões e aportes e chama `computeFreeNow`.
    Lançamentos sem parte ou com dados ilegíveis vão para "revisar" (`from-rows.ts`).
  - Seletor de mês, chip "itens para revisar", livre de cada um, faixa do mês seguinte (R9), Contas
    fixas / Dia a dia / Futuro com estouro já descontado, parcelas automáticas à vista, "De onde veio"
    (Sheet), "+ Registrar gasto" e últimos lançamentos. Estados vazio, sem renda, carregando, erro e
    negativo.
  - Falta: Drawer no mobile, estado 2 nas variantes A/B/C, nota de "primeiro mês" do estado 5,
    e auditoria de acessibilidade.
- [x] Ajustes do Designer (`C:\Users\Jorge\OpenBot\Shared\coupledin-revisao-telas-combinado.md`), 25/12,
  todos atrás de `VITE_ENABLE_COMBINADO` (com a chave desligada as telas ficam como antes):
  - 1: a tela inicial nova não mostra a antiga enquanto carrega. 3: com a chave ligada, Configurações
    esconde a divisão antiga e o limite por categoria.
  - 2: sem par, a tela inicial e `/combinado` mostram o convite ("Compartilhar convite" → `/invite`).
  - 4: Contas fixas, Dia a dia, Futuro e "Já usados de {mês}" abrem o "De onde veio" de cada parte.
  - 5: modal de lançamento rola no celular, pergunta "Do casal ou seu?" logo depois do valor,
    Observações no fim, opções de 44px, "Pessoal (sai do livre)", dicas em Conta fixa / Dia a dia e
    "Quem pagou" com a nota "Só entra no acerto. Não muda o livre."
  - 7: gasto com "−", estorno com "+" e selo "Estorno"; gastos pessoais aparecem mesmo em R$ 0,00.
  - 8: aviso de proposta com o resumo (forma e partes) e "Ver no combinado". 9: `/combinado` com
    carregando, erro com "Tentar de novo", livre de cada um no plano de agora, formulário agrupado,
    descrição das formas, escolhida em destaque, sinal "−" e o motivo de não poder propor.
  - 10: cartão de Configurações com carregando, selo "Proposta pendente" e botão de 44px.
  - Textos aprovados pelo CEO: "Parte de X no estouro..." e "Antes de mostrar o livre, revisem {n}
    lançamentos de {mês}" (singular com 1).
  - Fora, porque mudam regra aprovada: 6 (nota R17/R21 do estado negativo: o excesso é zero nesta
    entrega) e "· entra no acerto" do item 7 (decisão 5: o acerto antigo não muda).
  - Item 11 em parte: rótulos do modal sem `opacity-60` (com a chave ligada). A troca para os tokens de
    cor (`bg-warning-bg`, `text-negative`...) fica para a Task 1b, porque esses tokens ainda não existem;
    os selos novos usam âmbar/verde provisórios.
- [x] `main` juntada no branch (merge de `7bf24ee`, PR #11). Erros do Combinado e "nada mudou" seguem
  com texto próprio no modal; o resto usa `toPtBrErrorMessage` da main.
- [x] Aporte em meta (`ContributeToGoalModal`) mostra o mesmo saldo da tela de metas: valor manual +
  investimentos ligados (`goalSavedAmount`). Antes lia só `saved_amount`.
- [x] Aceitar um plano que começa no mês atual copia rendas (em reais) e divisão para `couples.settings`;
  "Meio a meio" e "Mesma sobra" viram `fixed`. Plano de mês futuro não mexe no acerto de agora
  (decisão do CEO, 25/12). Migração `20261227200000`.
- [x] Ressalvas do QA no PR #10 (`revisao-qa-pr10-combinado.md`) e auditoria do Financeiro
  (`auditoria-financeiro-o-combinado.md`), 25/12:
  - R1: o gatilho mantém a parte e o dono escolhidos à mão numa edição, se ainda forem válidos
    (`20261227210000`).
  - R2 / D3: `activeSince` usa a data do aceite (`accepted_at`) no fuso de Brasília.
  - R3: a edição de lançamento avisa quando nada foi salvo (sem falso "salvo") e não zera
    `is_recurring`; o chip "itens para revisar" leva a `/revisar`, que lista os lançamentos sem parte
    com o botão "Classificar".
  - R4: sem `created_by`, a primeira pessoa é quem entrou primeiro no casal (desempate pelo id), como
    no banco. Proposta para "Este mês" avisa que substitui o plano já aceito para o mês seguinte.
  - D1: opção "Não é gasto" (fatura, Pix ao par, aplicação) com parte `neutral`. D2: editar uma
    parcela não muda o mês dela. D5: parcelas em centavos (R22). D6: a edição abre com a parte salva
    (meta, não é gasto, parcelado) e, sem parte, obriga a escolher.
  - D4: o acerto antigo de Relatórios aparece como "Valor provisório" com a chave ligada.
  - D7 (fora, precisa do fundador): só quem criou o lançamento consegue editá-lo (RLS). Em `/revisar`
    o par vê "só quem lançou pode classificar". Deixar o par classificar exige mudar política RLS ou
    criar uma função no banco.
- [x] Ressalvas 1 e 2 do QA no PR #10 final (`revisao-qa-pr10-final-f8f56fb.md`), 25/12, branch
  `claude/combinado-reembolso`:
  - Reembolso (Entrada, categoria "Reembolso"): com a chave ligada, o modal pergunta "De onde era o
    gasto devolvido?" (do casal fixa/dia a dia, pessoal de quem, não é gasto) e grava essa parte com o
    valor positivo, que desconta do gasto (R11). Sem escolha, não salva. Assim sai de "itens para
    revisar". O banco continua deixando Reembolso sem parte (só a pessoa sabe de onde era).
  - Outra Entrada editada volta a `neutral` se estava em outra parte (ex.: deixou de ser reembolso).
  - Bug antigo corrigido: editar uma Entrada trocava a categoria por "Outros ganhos".
  - `/revisar`: erro de leitura mostra "Não deu para carregar..." com "Tentar de novo".
- Testes: 617 do app e 16 roteiros de permissão do banco, todos passando no Postgres local.
  `npx tsc --noEmit` continua com os 41 erros antigos.
- Riscos conhecidos: cartão sem fechamento/vencimento conta pelo mês da fatura; aportes de quem saiu
  do casal são ignorados; reembolso de mês já fechado entra no mês da data, sem o "ajuste" da R20
  (ainda não implementada); "Não é gasto" aparece como "Individual" nas telas antigas.

### Ordem das migrations para o banco real
A `main` (`7bf24ee`, PR #11 integrado) e o banco real já têm até `20261227136000` (o CEO informou em
25/12: tudo aplicado pelo SQL Editor, 131000-136000 primeiro e 110000-130000 depois; não há histórico
de `db push`). As demais, nesta ordem, sem renumerar:

| Ordem | Migration | PR |
|---|---|---|
| 1 | `20261227140000_transaction_owner_rules` | #10 |
| 2 | `20261227150000_transaction_derive_part` | #10 |
| 3 | `20261227200000_accept_plan_copia_settings` | #10 |
| 4 | `20261227210000_derive_part_respeita_edicao` | #10 |
| 5 | `20261228110000_pluggy_items` | #7 |

Banco antes de ligar as chaves (`VITE_ENABLE_COMBINADO`, `VITE_ENABLE_OPEN_FINANCE`). Rodar
`backfill_transaction_parts()` depois da 2.
- Arquivo único para o fundador rodar no SQL Editor (1 a 4 entre `begin`/`commit`, mais o passo do
  backfill e a conferência): `C:\Users\Jorge\OpenBot\Shared\coupledin\pr10-migrations-140000-210000.sql`.
  Testado num Postgres temporário na mesma ordem do banco real: aplica, roda de novo sem estragar e os
  16 roteiros passam. Se falhar no real, nada fica gravado.
- Risco: um plano aceito para o mês seguinte só chega a `couples.settings` quando alguém aceitar outro
  plano no mês dele; até lá o acerto antigo usa os valores anteriores.
- **Banco real:** as migrações `20261227140000`, `20261227150000`, `20261227200000` e
  `20261227210000` **não** foram aplicadas por mim. Precisam da aprovação do fundador. Conferir se alguma integração aplica migrações
  ao entrar na `main`.
- PR #10 integrado na `main` (`b9255c7`). Próximo: terminar a Task 5 (lista acima),
  Task 1b (cores), teste pela tela com duas contas de teste e Task 6 (publicação, com o fundador).

## Em andamento: Open Finance (Pluggy), desligado
Pedido do fundador em 25/12/2026. Branch `claude/pluggy-connect`, PR #7 (sem merge; a `main` com o PR #10 foi juntada em 25/12).
Detalhes, variáveis e passos para ligar: `docs/open-finance-pluggy.md`.
- [x] Token de conexão por POST com login, widget atrás de `VITE_ENABLE_OPEN_FINANCE`, registro do
  item conferido na Pluggy, webhook autenticado em `/api/pluggy/webhook`, tabela `pluggy_items` com RLS.
- Testes (depois de juntar a `main`): 663 do app e 17 roteiros de permissão do banco, todos passando no
  Postgres local.
  `npx tsc --noEmit` continua com os 41 erros antigos.
- **Banco real:** a migração `20261228110000_pluggy_items` **não** foi aplicada. SQL pronto para o SQL
  Editor (entre `begin`/`commit`): `C:\Users\Jorge\OpenBot\Shared\coupledin\pr7-migration.sql`.
- Falta o ok do fundador para: aplicar a migração, configurar as variáveis na Vercel e cadastrar o
  webhook `https://coupledin.site/api/pluggy/webhook` no painel da Pluggy.
- Atenção: o `AGENTS.md` e o roadmap dizem "Pluggy só depois do teste com 10 a 15 casais". O código
  fica pronto e desligado; ligar em produção continua sendo decisão do fundador.
- 25/12/2026: em produção, "Conectar banco" falhou com mensagem genérica. Branch
  `claude/pluggy-erro-diagnostico`: o log passa a dizer etapa e motivo (`[pluggy] falha ao conectar: ...`)
  e a tela mostra a causa em português. Suspeita (não confirmada): `SUPABASE_SERVICE_ROLE_KEY` ausente ou
  inválida na Vercel; o Open Finance é o primeiro uso dessa chave. Guia: `docs/open-finance-pluggy.md`.
- Widget minúsculo no celular (PR #15, integrado na `main`): o `Card` usa
  `backdrop-filter`, que prendia o modal `position: fixed` da Pluggy ao tamanho do card. O widget agora
  abre num portal direto no `<body>` (`src/components/pluggy-portal.tsx`): tela cheia até 500px, janela
  320×568 no desktop. Falta conferir num celular real.
- 25/12/2026, contas, saldos e investimentos (branch `claude/pluggy-contas-investimentos`, em cima do
  PR #14, sem merge): migração `20261229110000_pluggy_contas_investimentos` (tabelas `pluggy_accounts`
  e `pluggy_investments`, casal só lê, teste com outro casal), leitura no servidor quando o item está
  `UPDATED` (cadastro, webhook e botão **Atualizar**), uso pessoal grátis pelo Meu Pluggy com uma
  credencial por pessoa (`PLUGGY_PERSONAL_N_*`). Telas: contas no cartão de Configurações e seção "Do
  banco" em Investimentos. **Não** aplicada no banco real (PR #17).
- 25/12/2026, lançamentos na fila Revisar (branch `claude/pluggy-lancamentos`, em cima do PR #17, sem
  merge): migração `20261229120000_pluggy_lancamentos` (dica do banco e conta de origem na fila,
  ligação cartão do banco ↔ cartão do app por `link_pluggy_card`, `confirm_import_items` com origem
  `open_finance` e recusa de compra de cartão não ligado). Últimos 45 dias, só compensados, sem
  duplicata pelo id da Pluggy. Telas: selo "Open Finance" e aviso de cartão não ligado em Revisar,
  ligação em Cartões. **Não** aplicada no banco real. Falta: mês da fatura pelo vencimento (R9 [N]).
- 25/12/2026, correções da QA (`revisao-qa-pr14-17-18-pluggy-dados.md`): entrada no cartão
  (pagamento da fatura ou estorno) não confirma mais, só ignora (tela e `confirm_import_items`, migração
  `20261229120000` alterada); "Atualizar" só diz "atualizado" quando leu e nomeia o banco que precisa de
  novo login, ainda atualiza ou ficou sem lançamentos; investimento resgatado por inteiro some. PRs #17 e
  #18 passam a ter base `main` (ordem: #14, #17, #18).

## Correções da varredura de bugs da `main` (integradas pelos PRs #9 e #11)
Relatório: `C:\Users\Jorge\OpenBot\Shared\coupledin\varredura-bugs-main.md`. A `main` foi juntada no
`claude/o-combinado` em 25/12 (merge de `7bf24ee`). O texto abaixo é o histórico dessa entrega.
- [x] Editar cartão não divide mais o limite por 100 (commit isolado `918d909`, pode ser publicado sozinho).
- [x] Fotos de metas (`goal_covers`): só o próprio casal grava, troca ou apaga na sua pasta; o bucket
  aceita só JPG, PNG e WebP até 5 MB. Migração `20261227131000`.
- [x] `cards`: saíram as policies antigas que aceitavam `couple_id` de outro casal. Antes disso, cada
  cartão antigo sem `couple_id` é ligado ao casal do dono. Migração `20261227132000`.
- [x] Convite: `join_couple_with_invite` trava o casal durante a entrada, recusa quem já tem espaço e
  explica o erro em português. Migração `20261227133000`.
- [x] Excluir e salvar só confirmam quando o banco mudou algo (cartão, lançamento, meta, investimento,
  orçamento, acerto, importação, nome e foto do perfil).
- [x] Contas fixas do mês gravam em nome de quem abre o app e avisam quando falham. O índice único
  parcial fazia o Postgres recusar o `upsert` (erro 42P10): na `main`, nenhuma conta fixa é gerada
  automaticamente. Virou índice único comum. Migração `20261227135000`.
- [x] Acertos (`settlements`) e pagamentos de fatura (`card_payments`) só aceitam pessoas e cartões do
  próprio casal (item 12). Migração `20261227134000`.
- Testes: 345 do app e 11 roteiros de permissão do banco, todos passando no Postgres local.
  `npx tsc --noEmit` continua com os 41 erros antigos.
- **Banco real:** as migrações `20261227131000` a `20261227135000` **não** foram aplicadas. Precisam da
  aprovação do fundador. Foram renumeradas para ficar antes das do PR #10 (`20261227140000`): ordem de
  merge e de aplicação proposta PR #9, depois PR #10, depois PR #7 (`20261228110000`, sempre por último).
- Riscos: cartões antigos de quem não tem casal continuam sem aparecer; contas fixas geradas passam a ter
  como autor quem abriu o app (quem paga não muda).
- Continuação no branch `claude/correcoes-main-2` (sai do `claude/correcoes-main` e traz os commits dele):
  - [x] Item 6: quem pagou aparece certo (`src/lib/payer.ts`).
  - [x] Item 7: Lançamentos, Relatórios e Configurações leem os lançamentos do casal pelo mesmo hook.
  - [x] Item 8: tela Cartões soma pelo mês da fatura, com limite usado e parcelas (`src/lib/card-bills.ts`).
  - [x] Item 9: saldo da meta soma o valor manual e os investimentos ligados; a foto aparece no card.
  - [x] Item 10: carteira avalia cada lote (renda fixa pela taxa de cada compra) e guarda a cotação.
  - [x] Item 11: Relatórios do mês com cálculo em centavos (`src/lib/report-metrics.ts`).
  - [x] Item 13: datas no fuso de São Paulo e no formato brasileiro (`src/lib/dates.ts`).
  - [x] Item 14: cartão que fecha dia 29, 30 ou 31 usa o último dia em meses curtos, no app e na
    importação (migração `20261227136000`, renumerada para ficar antes das do PR #10).
  - [x] Item 15: erros mostrados em português (`src/lib/error-messages.ts`) e página de erro traduzida.
  - [x] Item 16: token da Brapi só no servidor (`BRAPI_TOKEN`, sem `VITE_`); avatar sem foto usa
    iniciais locais, sem DiceBear; `vercel*logs*.txt` no `.gitignore`.
  - [x] Foto da meta: só JPG, PNG ou WebP até 5 MB, também na tela (antes só o bucket recusava).
  - [x] D2 da auditoria financeira: editar uma parcela não a leva mais para o mês da 1ª parcela; a
    edição não zera a recorrência e não diz "salvo" quando o banco não mudou nada.
  - **Vercel:** criar `BRAPI_TOKEN` (só servidor) com o mesmo valor e apagar `VITE_BRAPI_TOKEN`. O token
    antigo ficou público no navegador: o ideal é gerar um novo na Brapi.
- Faltou: 8.4 e 10.4 do relatório, `cards.couple_id` obrigatório e a saída de um espaço criado por engano.

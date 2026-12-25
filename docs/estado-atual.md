# Estado atual do CoupleDin

**Atualizado em:** 25/12/2026 · **Por:** Tech Lead (correções da main, parte 2)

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

## Em andamento: entrega "O Combinado"
Objetivo: a tela inicial mostra o **livre de cada um**. Plano: `docs/superpowers/plans/2026-12-25-o-combinado.md`.
Branch `claude/o-combinado` (não integrado na `main`).
- [x] Tasks 0 e 1: cálculo puro em `src/lib/combinado`, com as correções do QA (mês e data validados).
- [x] Task 2: tabela `couple_plans` (proposta e aceite pelo parceiro) e `couples.created_by`.
- [x] Task 3: parte, dono e parcela de cada lançamento, com preenchimento dos antigos.
- Testes: 332 do app e 5 roteiros de permissão do banco, todos passando no Postgres local.
  `npx tsc --noEmit` continua com os 41 erros antigos.
- **Banco real:** as migrações `20261227110000`, `20261227120000` e `20261227130000` **não** foram
  aplicadas. Precisam da aprovação do fundador.
- Próximo: Task 4 (tela `/combinado` e "do casal ou seu?" no lançamento), Task 1b (cores), Task 5 (tela inicial).

## Em andamento: correções da varredura de bugs da `main`
Relatório: `C:\Users\Jorge\OpenBot\Shared\coupledin\varredura-bugs-main.md`. Branch `claude/correcoes-main`
(a partir da `main`, separado do Combinado). Não integrado.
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

# Estado atual do CoupleDin

**Atualizado em:** 25/12/2026 · **Por:** Tech Lead (O Combinado, revisão do QA das Tasks 2 e 3 e início da Task 4)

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
- Testes: 376 do app e 7 roteiros de permissão do banco, todos passando no Postgres local.
  `npx tsc --noEmit` continua com os 41 erros antigos.
- **Banco real:** as migrações `20261227110000` a `20261227150000` **não** foram aplicadas por mim.
  Precisam da aprovação do fundador. Conferir se alguma integração aplica migrações ao entrar na `main`.
- Em aberto (pergunta ao CEO): copiar o plano aceito para `couples.settings`. Os modelos não batem
  ("Mesma sobra" não existe no acerto antigo) e um plano aceito para o mês seguinte não deveria mudar o
  acerto de hoje.
- Próximo: Task 4 (tela `/combinado`, aviso de proposta e "do casal ou seu?" no lançamento),
  Task 1b (cores), Task 5 (tela inicial).

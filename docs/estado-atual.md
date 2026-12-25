# Estado atual do CoupleDin

**Atualizado em:** 25/12/2026 · **Por:** Tech Lead (O Combinado, Tasks 2 e 3)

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

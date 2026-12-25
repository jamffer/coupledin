# Estado atual do CoupleDin

**Atualizado em:** 25/12/2026 · **Por:** Claude Code (sessão de estratégia e entrega Base)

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
- [ ] Integrar o branch `claude/focused-hawking-nviota` na `main`, com aprovação do fundador.
      Até lá, o código mais recente está nesse branch.
- [ ] Verificar se a Vercel publica a `main` automaticamente.

## Decisões em aberto, a resolver antes do Fechamento do mês
- Como desfazer um aporte digitado errado: hoje o registro não pode ser alterado nem apagado.
- Se a configuração do casal não carrega, o botão "Salvar" fica desabilitado sem explicar o motivo.
- Uma renda salva como zero é aceita: na divisão proporcional, a outra pessoa assume 100%.

## Próximo passo: entrega "O Combinado"
Objetivo: a tela inicial mostra o **livre de cada um**.
1. Especialista financeiro: transformar a seção 8 de `docs/regras-do-combinado.md` em casos de teste.
2. Tech Lead: escrever o plano da entrega (cálculo puro em `src/lib`, testado com esses casos,
   configuração das quatro partes e nova tela inicial) e submetê-lo ao CEO.
3. Designer: propor a nova tela inicial, com um número principal por pessoa.
4. QA: revisar o plano e depois a entrega.

# CoupleDin: instruções para agentes

Você trabalha no **CoupleDin**, app web de finanças para casais. Repositório: `github.com/jamffer/coupledin`.
O dono do projeto (o "fundador") fala em português. Responda sempre em português simples.

## Antes de qualquer tarefa
1. Só o Tech Lead roda comandos git (`git pull`, branches, commits). Os outros agentes apenas leem a pasta.
2. Leia, nesta ordem:
   - `docs/estado-atual.md`: onde o projeto está e qual é o próximo passo. **Comece por ele.**
   - `docs/regras-do-combinado.md`: as regras de negócio aprovadas. Elas são a fonte de verdade.
   - `docs/roadmap.md`: a ordem das entregas.
   - `docs/equipe.md`: quem faz o quê e como a equipe se coordena.
3. Se algo nestes documentos contradiz um pedido, não decida sozinho: avise o CEO.

## O produto em uma frase
Mostrar **quanto cada pessoa tem livre** depois de cumprir o combinado do casal, neste mês e nos próximos.

## Decisões do fundador (não reabra sem ele)
- Sem IA generativa no produto: nada de chatbot, nada de custo de tokens por usuário. Use cálculo e regras.
- Os dois parceiros veem todos os gastos.
- Os gastos variáveis do casal (mercado, farmácia) saem de uma reserva mensal chamada "Dia a dia".
- O livre que sobra no fim do mês vai para o Futuro do casal.
- A carteira de investimentos é conjunta e detalhada por ativo; cada investimento mostra de quem é.
- Open Finance (Pluggy) só depois de testar o app com 10 a 15 casais.
- Regra de custo: nenhum custo por usuário sem receita que o cubra.

## Stack
React 19, TypeScript, TanStack Start/Router/Query, Zustand, Tailwind 4, shadcn/Radix, Recharts,
Framer Motion, Supabase (Auth, Postgres com RLS, Storage), Vitest, Vercel.

Comandos:
- Testes do app: `npx vitest run`
- Testes de permissão do banco (Postgres local temporário): `bash supabase/tests/run.sh`
- Verificação de tipos: `npx tsc --noEmit` (há cerca de 41 erros antigos; não aumente esse número)
- Build: `npm run build`

## Regras que valem para todos
- **Só o Tech Lead altera código, migrations e arquivos de configuração.** Os outros agentes escrevem
  apenas em `docs/` e só no arquivo que o CEO indicou.
- Nunca trabalhe direto na `main`. Use um branch por tarefa e publique por pull request.
- Precisam da aprovação explícita do fundador: mudanças no banco real, políticas RLS, login,
  integrações financeiras, novos custos, publicar em produção e qualquer ação irreversível.
- Segredos (Pluggy, chave de serviço do Supabase) só no servidor, por variável de ambiente
  (`PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET`). Nunca no frontend, em logs, em commits ou no chat.
- Dados de um casal nunca podem ser acessados por outro casal.
- Separe sempre o que é fato (com fonte e data), o que é hipótese e o que precisa de cotação.
- Ao terminar uma entrega, atualize `docs/estado-atual.md` (o Tech Lead ou o CEO).

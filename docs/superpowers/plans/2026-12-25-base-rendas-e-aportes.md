# Base: rendas e aportes — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer as rendas do casal serem salvas de verdade e o aporte em metas funcionar sem alterar o saldo.

**Architecture:** O banco passa a permitir que membros do casal leiam e alterem só a coluna `settings`. O aporte sai de `transactions` e vai para a tabela `goal_contributions`, gravada junto com o total da meta por uma função atômica. As telas atuais continuam; só os hooks mudam.

**Tech Stack:** React 19, TypeScript, TanStack Query, Supabase (Postgres 17), Vitest, Postgres local para testes de permissão.

**Spec:** `docs/regras-do-combinado.md` (R4, R12, R18 e seção 10)

## Global Constraints

- Node 22.x; nenhuma dependência nova.
- Aporte não é gasto e nunca aparece como dinheiro disponível (R12).
- Dados de um casal nunca podem ser lidos ou alterados por outro.
- Textos da interface em português.
- Ponto de partida: 64 testes passando e 42 erros de TypeScript. Nenhum teste pode quebrar, e os erros não podem aumentar.
- Migrações só vão para o banco real na Task 4, com autorização explícita.

**Fora deste plano:** cálculo do livre, aceite dos dois (R2), "Mesma sobra", mudança do mês do cartão e tela inicial. Pertencem à entrega "O Combinado".

## Review Focus

1. Gravação que não altera nenhuma linha: deve mostrar erro, não sucesso (Task 1).
2. Salvar antes de as configurações carregarem: não pode apagar o que já existe (Task 1).
3. Pessoa de outro casal com o id da meta: deve ser recusada (Task 2).
4. Dois aportes com a tela desatualizada: os dois valores devem somar (Task 2).
5. Aporte feito às 22h no Brasil: deve usar a data local, não a do dia seguinte (Task 3).

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `supabase/tests/run.sh` | Sobe um Postgres temporário, aplica as migrações e roda os testes SQL |
| `supabase/tests/stub.sql` | Imita o mínimo do Supabase: papéis, `auth`, `storage` |
| `supabase/tests/*.test.sql` | Testes de permissão |
| `supabase/migrations/20261226120000_couple_settings_access.sql` | Acesso a `couples.settings` |
| `supabase/migrations/20261226130000_goal_contributions.sql` | Tabela e função de aporte |
| `src/hooks/use-couple-settings.ts`, `src/routes/configuracoes.tsx` | Salvar rendas |
| `src/hooks/use-goals.ts`, `src/components/investments/contribute-to-goal-modal.tsx` | Aportar |
| `src/integrations/supabase/types.ts` | Tipos da nova tabela e função |

---

### Task 1: Rendas salvas de verdade

**Files:**
- Create: `supabase/tests/run.sh`, `supabase/tests/stub.sql`, `supabase/tests/couple_settings.test.sql`
- Create: `supabase/migrations/20261226120000_couple_settings_access.sql`
- Modify: `src/hooks/use-couple-settings.ts`, `src/routes/configuracoes.tsx` (botão "Salvar Configurações")
- Test: `src/hooks/__tests__/use-couple-settings.test.tsx`

**Interfaces:**
- Produces: `supabase/tests/run.sh`, que sai com código 0 só se todos os `*.test.sql` passarem. A assinatura de `useCoupleSettings()` não muda.

- [ ] **Step 1: Criar o ambiente de teste SQL**

`run.sh` usa `/usr/lib/postgresql/*/bin`, cria o banco em `mktemp -d` acessível só por socket e roda, com `ON_ERROR_STOP=1`: `stub.sql`, todas as migrações em ordem e cada `*.test.sql`. Se for root, inicia o servidor como `postgres`. Um `trap` encerra o servidor e apaga apenas a pasta temporária criada.

`stub.sql` cria:
- papéis `anon`, `authenticated` e `service_role` (este com `BYPASSRLS`);
- `auth.users(id, email, raw_user_meta_data)` e `auth.uid()`, que lê `request.jwt.claim.sub`;
- `storage.buckets(id, name, public)`, `storage.objects(id, bucket_id, name, owner)` e `storage.foldername(text)`;
- o schema `extensions` e a publicação `supabase_realtime`;
- `USAGE` nos schemas e `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES` aos três papéis, como no projeto real.

- [ ] **Step 2: Escrever o teste SQL que falha**

`couple_settings.test.sql` cria os usuários A, B e C. A cria um casal, B entra pelo convite e C cria outro casal. Cada verificação é um bloco `DO` com `ASSERT`:
- B grava `settings = '{"incomes":{"a":6000}}'` no próprio casal: 1 linha alterada.
- A lê `settings->'incomes'->>'a'` = `'6000'`.
- B tenta alterar `invite_code` e `name`: erro `insufficient_privilege`.
- B tenta `INSERT` em `couples`: erro `insufficient_privilege`.
- C tenta alterar `settings` do casal de A: 0 linhas.
- C não enxerga o casal de A: 0 linhas.
- `get_my_invite_code()` continua devolvendo o código para A.

- [ ] **Step 3: Rodar e ver falhar**

Run: `bash supabase/tests/run.sh`
Expected: FAIL em `couple_settings.test.sql`, com 0 linhas alteradas por B.

- [ ] **Step 4: Criar a migração**

```sql
REVOKE INSERT, UPDATE ON public.couples FROM authenticated;
GRANT SELECT (settings), UPDATE (settings) ON public.couples TO authenticated;

CREATE POLICY "Couple members can update their settings"
  ON public.couples FOR UPDATE TO authenticated
  USING (id = public.get_my_couple_id())
  WITH CHECK (id = public.get_my_couple_id());
```

O `REVOKE` é essencial: hoje o papel tem permissão sobre `invite_code`, e só a falta de política impede o uso. `create_couple` não é afetada, pois é `SECURITY DEFINER`.

- [ ] **Step 5: Rodar e ver passar**

Run: `bash supabase/tests/run.sh`
Expected: código 0.

- [ ] **Step 6: Escrever os testes do hook**

Com `renderHook`, `QueryClientProvider` e mocks de `@/integrations/supabase/client`, `./use-profile` e `sonner`:
- `"mostra erro quando nenhuma linha é alterada"`: o update devolve `{ data: null, error: { code: "PGRST116" } }`; `toast.error` é chamado com `"Não foi possível salvar. Tente novamente."`, e `toast.success` não é chamado.
- `"não grava antes de as configurações carregarem"`: a leitura fica pendente; `mutateAsync` rejeita, e `update` não é chamado.
- `"confirma quando a linha é alterada"`: o update devolve `{ data: { id: "couple-1" }, error: null }`; `toast.success` é chamado.

Run: `npx vitest run src/hooks/__tests__/use-couple-settings.test.tsx`
Expected: os dois primeiros FAIL.

- [ ] **Step 7: Corrigir o hook e o botão**

- Encadear `.select("id").single()` no update, para 0 linhas virar erro.
- Lançar erro se `settings` for `undefined`.
- Trocar a mensagem de erro pela do teste.
- Em `configuracoes.tsx`, desabilitar o botão com `useUpdateCoupleSettings.isPending || !settings`.

- [ ] **Step 8: Rodar tudo**

Run: `npx vitest run`
Expected: 67 testes PASS.

- [ ] **Step 9: Commit**

```bash
git add supabase/tests supabase/migrations/20261226120000_couple_settings_access.sql src/hooks src/routes/configuracoes.tsx
git commit -m "fix: salvar de verdade as rendas e a divisao do casal"
```

---

### Task 2: Registro de aportes no banco

**Files:**
- Create: `supabase/migrations/20261226130000_goal_contributions.sql`
- Modify: `src/integrations/supabase/types.ts`
- Test: `supabase/tests/goal_contributions.test.sql`

**Interfaces:**
- Consumes: `supabase/tests/run.sh` (Task 1).
- Produces: `contribute_to_goal(p_goal_id uuid, p_amount numeric, p_date date) RETURNS numeric`, que devolve o novo total guardado. Tabela `goal_contributions(id, couple_id, goal_id, contributor_id, amount, date, created_at)`.

- [ ] **Step 1: Escrever o teste SQL que falha**

Mesmos usuários da Task 1, com uma meta de B:
- Aportes seguidos de 100 (A) e 50 (B): a segunda chamada devolve `150`, há 2 registros e cada um tem o `contributor_id` certo.
- `100.005` é gravado como `100.01`.
- Valores `0`, `-1` e `NULL`: erro `invalid amount`, sem novo registro nem mudança na meta.
- C aporta na meta de B: erro `goal not found`, e o total não muda.
- C não vê registros do casal de A.
- C insere direto na tabela com o `couple_id` de A: erro `insufficient_privilege`.
- A insere direto em nome de B: erro `insufficient_privilege`.
- A tenta `UPDATE` ou `DELETE` em um registro: erro `insufficient_privilege`.
- Excluir a meta mantém os registros, com `goal_id` nulo.
- `transactions` continua com 0 linhas.

Run: `bash supabase/tests/run.sh`
Expected: FAIL, função inexistente.

- [ ] **Step 2: Criar a migração**

Tabela:
- `couple_id` obrigatório, `ON DELETE CASCADE`.
- `goal_id` → `goals`, `ON DELETE SET NULL`; `contributor_id` → `profiles`, `ON DELETE SET NULL`.
- `amount numeric(14,2) NOT NULL CHECK (amount > 0)`, `date date NOT NULL`, `created_at timestamptz NOT NULL DEFAULT now()`.
- Índices em `(couple_id, date)`, `(goal_id)` e `(contributor_id)`.

Acesso:
- RLS ligada. `REVOKE ALL` de `anon` e `authenticated`; depois, só `SELECT, INSERT` para `authenticated` e `ALL` para `service_role`.
- `SELECT` com `couple_id = public.get_my_couple_id()`.
- `INSERT` exige `contributor_id = auth.uid()`, o próprio casal e uma meta do mesmo casal.

Função:

```sql
CREATE FUNCTION public.contribute_to_goal(p_goal_id uuid, p_amount numeric, p_date date)
RETURNS numeric
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_couple uuid;
  v_saved numeric;
  v_amount numeric := round(p_amount, 2);
BEGIN
  IF v_amount IS NULL OR v_amount <= 0 THEN
    RAISE EXCEPTION 'invalid amount';
  END IF;

  UPDATE public.goals
     SET saved_amount = COALESCE(saved_amount, 0) + v_amount
   WHERE id = p_goal_id AND couple_id = public.get_my_couple_id()
  RETURNING couple_id, saved_amount INTO v_couple, v_saved;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'goal not found';
  END IF;

  INSERT INTO public.goal_contributions (couple_id, goal_id, contributor_id, amount, date)
  VALUES (v_couple, p_goal_id, auth.uid(), v_amount, p_date);

  RETURN v_saved;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.contribute_to_goal(uuid, numeric, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contribute_to_goal(uuid, numeric, date) TO authenticated;
```

- [ ] **Step 3: Rodar e ver passar**

Run: `bash supabase/tests/run.sh`
Expected: código 0 nos dois arquivos de teste.

- [ ] **Step 4: Atualizar `types.ts`**

Adicionar `goal_contributions` (Row, Insert, Update, Relationships), no formato de `goal_investments`, e `contribute_to_goal: { Args: { p_goal_id: string; p_amount: number; p_date: string }; Returns: number }` em `Functions`.

- [ ] **Step 5: Commit**

```bash
git add supabase src/integrations/supabase/types.ts
git commit -m "feat: registrar aportes em metas fora das transacoes"
```

---

### Task 3: Aportar pela tela

**Files:**
- Modify: `src/hooks/use-goals.ts` (`useContributeToGoal`), `src/components/investments/contribute-to-goal-modal.tsx`
- Test: `src/hooks/__tests__/use-contribute-to-goal.test.tsx`

**Interfaces:**
- Consumes: `contribute_to_goal` (Task 2).
- Produces: `useContributeToGoal()` com entrada `{ goalId: string; amount: number }`. O campo `currentSavedAmount` deixa de existir.

- [ ] **Step 1: Escrever os testes que falham**

Com `supabase.rpc` e `supabase.from` simulados:
- `"grava o aporte pela função do banco"`: com o relógio em 25/12/2026, `rpc` recebe `("contribute_to_goal", { p_goal_id: "goal-1", p_amount: 300, p_date: "2026-12-25" })`, e `from` não é chamado com `"transactions"`.
- `"usa a data local à noite"`: `process.env.TZ = "America/Sao_Paulo"` antes dos imports e relógio em `2026-12-26T01:00:00Z`; `p_date` é `"2026-12-25"`.
- `"desfaz o valor na tela quando falha"`: cache com `saved_amount: 100`; `rpc` devolve erro; o cache volta a 100, e `toast.error` é chamado.

Run: `npx vitest run src/hooks/__tests__/use-contribute-to-goal.test.tsx`
Expected: FAIL.

- [ ] **Step 2: Corrigir o hook e a janela**

- Substituir as duas gravações por `supabase.rpc`, com a data em `format(new Date(), "yyyy-MM-dd")`, do `date-fns`.
- Manter a atualização otimista e o desfazer.
- Em `onSettled`, atualizar só `goals`; `transactions` e `dashboard-metrics` não mudam mais.
- Remover `currentSavedAmount` da janela.

- [ ] **Step 3: Rodar tudo**

Run, em paralelo: `npx vitest run`, `npx tsc --noEmit` e `npm run build`
Expected: 70 testes PASS, no máximo 41 erros de TypeScript, nenhum em `use-goals.ts`, e build concluído.

- [ ] **Step 4: Commit**

```bash
git add src
git commit -m "fix: aporte em meta funciona e nao altera o saldo"
```

---

### Task 4: Publicar e conferir

**Files:** nenhum.

- [ ] **Step 1: Pedir autorização** para aplicar as duas migrações no projeto Supabase `lmagmbrbgjxqogwqfres` e para usar duas contas de teste. Parar até a resposta.
- [ ] **Step 2: Aplicar** as migrações, na ordem, e confirmar as versões na lista do projeto.
- [ ] **Step 3: Rodar os avisos de segurança do Supabase.** Expected: nenhum aviso novo além dos 4 já conhecidos.
- [ ] **Step 4: Testar no app**, com um casal de teste:
  - Salvar rendas de 6.000 e 4.000, recarregar e entrar como o parceiro: os dois veem os mesmos valores.
  - Aportar R$ 300: a meta sobe 300, e "Saldo total" e transações não mudam.
- [ ] **Step 5: Apagar somente os dados de teste** criados no Step 4, depois de listá-los.
- [ ] **Step 6: Publicar o código só depois das migrações.** O app novo depende delas; o app atual continua funcionando com elas.

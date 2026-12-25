# O Combinado: cálculo, quatro partes e livre na tela inicial — plano de implementação

> **Situação:** Tasks 0, 1, 2 e 3 feitas no branch `claude/o-combinado` (332 testes do app, 5 roteiros SQL), já com as correções obrigatórias de `revisao-qa-plano-combinado.md` · **Data:** 25/12/2026
> As migrações das Tasks 2 e 3 foram testadas **só no Postgres local** (WSL). Nada foi aplicado no Supabase real; isso espera a aprovação do fundador (Task 6).

**Goal:** A tela inicial mostra o **livre de cada um** neste mês, calculado pelas regras aprovadas.

**Architecture:** Um módulo puro em `src/lib/combinado/` recebe o plano e os lançamentos do mês e devolve
os números (sem tela, sem banco, sem `Date.now()`). O plano do casal sai de `couples.settings` e ganha
tabela própria, com proposta e aceite dos dois (R2). Cada lançamento ganha a "parte" onde entra e o dono.
A tela inicial e a configuração só chamam o módulo; nenhuma regra de dinheiro fica em componente.

**Tech Stack:** React 19, TypeScript, TanStack Query/Router, Supabase (Postgres com RLS), Vitest,
Postgres local para os testes de permissão (`supabase/tests/run.sh`).

**Spec:** `docs/regras-do-combinado.md` (R1 a R14, R17, R18, R21, R22 e os exemplos E1 a E7 da seção 8).
**Tela inicial:** `docs/nova-tela-inicial.md` (especificação do Designer, aceita pelo CEO em 25/12/2026, exceto a navegação de 4 destinos).

## Global Constraints

- Todo valor de dinheiro no módulo é **centavo inteiro** (`number` inteiro). Conversão de/para reais só na borda (R22).
- O módulo não importa nada de React, Supabase ou `date-fns` com data atual; o mês entra como `"YYYY-MM"`.
- Dados de um casal nunca podem ser lidos ou alterados por outro: cada tabela, coluna ou função nova tem teste com a pessoa C (outro casal).
- Nenhuma dependência nova. Textos da interface em português.
- Ponto de partida a medir na Task 0 (o `estado-atual.md` registra 76 testes do app e 2 roteiros SQL; cerca de 41 erros antigos de TypeScript). Nenhum teste pode quebrar e os erros não podem aumentar.
- Migrações só vão para o banco real com aprovação explícita do fundador (Task 6).
- A Vercel publica a `main` em produção automaticamente: **nada entra na `main` antes de as migrações estarem no banco real** e a nova tela fica atrás de uma chave (`VITE_ENABLE_COMBINADO`) até o teste pela tela.

## Fora deste plano (entrega 4 ou depois)

- Fechamento do mês com confirmação dos dois (R19), transferências do acerto na tela (R18), pendências, ajustes de mês fechado (R20).
  O módulo já calcula sobras e faltas (para testar E1 a E5), mas a tela desta entrega só mostra o livre.
- "Cabe no combinado?" (R16), mudança de renda com mês de início (R15) além do básico de "vale a partir do mês X".
- Conta conjunta como pagadora (R8, segundo parágrafo): não existe conta conjunta no app.
- Restringir quem altera gasto pessoal (R3, segundo item): pede mudança de política RLS em `transactions`, entrega separada.
- Reembolso de quem adiantou gasto pago com meta (R12, terceiro item).
- Trocar o mês do cartão nas telas antigas (Cartões, Relatórios); nesta entrega só o cálculo novo usa o vencimento.
- Acerto antigo em Relatórios (decisão 5): não muda; é refeito na entrega 4.
- Lista de contas fixas (decisão 1) e excesso trazido do mês anterior na tela (decisão 4).
- Navegação com 4 destinos (Início, Lançamentos, Futuro, Combinado), barra inferior no mobile e sidebar enxuta (decisão 8). A sidebar atual continua.

## Decisões do CEO (25/12/2026) sobre pontos ambíguos

Nenhuma muda regra aprovada; só define como implementar nesta entrega.

1. **Contas fixas:** um **total por mês**. O lançamento é marcado como "Conta fixa". A lista de contas fica para depois.
2. **R14, compra conjunta parcelada fora do plano:** a 1ª parcela é estouro das Contas fixas no mês dela; as parcelas seguintes entram **automaticamente** nas Contas fixas do plano, sem novo aceite. A tela mostra isso de forma visível ("Contas fixas: R$ 3.500 + R$ 300 do Sofá, parcela 2 de 10").
3. **R22:** nova coluna `couples.created_by`; nos casais existentes, o membro com o perfil mais antigo. Migration **só local** até o CEO pedir a aprovação do fundador.
4. **Excesso do mês anterior:** fica em **zero** nesta entrega (fechamento é a entrega 4; R21 trata o primeiro mês como adaptação). O campo `carriedExcess` já existe no cálculo e é testado, mas a tela passa zero.
5. **Acerto antigo (Relatórios):** **não muda** nesta entrega. Ele continua lendo `couples.settings`; o acerto é refeito na entrega 4.
6. **Renda zero:** aceita só com confirmação explícita ("Beto está sem renda este mês?"), e o app sugere "Mesma sobra" (R6).
7. **Tela inicial:** a base é `docs/nova-tela-inicial.md`: cartões de livre por pessoa, faixa "já usados de janeiro", resumo das três partes independentes, painel "De onde veio", os 6 estados e os textos.
8. **Navegação de 4 destinos:** fora desta entrega.
9. **Cores com contraste AA (seção 6.1 da especificação):** aceitas, em PR pequeno e separado (Task 1b).

### Tela inicial: perguntas abertas (antes da Task 5 e da Task 1b)

A especificação e as decisões 2, 4 e 5 não batem em alguns pontos. Cada item traz uma proposta.

1. **Estado 5, texto "Se fechar assim, esse valor sai do seu livre em janeiro."** Pela decisão 4 o excesso fica em zero nesta entrega, então em janeiro o livre não cai. O texto prometeria algo que o app não faz. Proposta: nesta entrega usar só "Passou R$ 180,00 do livre de dezembro", sem a nota da regra; a nota volta com o fechamento (entrega 4).
2. **Linhas "Excesso trazido de [mês]" e "Inclui −R$ 180,00 trazidos de novembro":** não aparecem nesta entrega (decisão 4). Os componentes aceitam o valor; a tela passa zero. Sem pergunta, só registro.
3. **Selo "Pago por Beto · entra no acerto":** o acerto antigo não muda (decisão 5) e não conhece as partes novas. Proposta: nesta entrega, só "Pago por Beto".
4. **"Dono pode editar; parceiro apenas visualiza" no "De onde veio":** a restrição real (R3, segundo item) está fora deste plano e o banco ainda deixa os dois alterarem. Esconder o botão só para o parceiro daria a impressão de proteção que não existe. Proposta: o painel é só leitura para os dois; a edição continua em Lançamentos.
5. **Destino de "Montar nosso combinado" e "Ajustar combinado":** a especificação aponta para `/configuracoes`; este plano cria `/combinado` (Task 4). Proposta: `/combinado`.
6. **Contas fixas com parcela automática (decisão 2):** a especificação não tem esse texto. Proposta: na linha "Contas fixas", subtexto `R$ 3.500,00 + R$ 300,00 do Sofá (parcela 2 de 10)`, e as parcelas aparecem no "De onde veio" das Contas fixas.
7. **Alcance da Task 1b (cores):** a tabela 6.1 troca também fundo, cartão, borda e o azul principal do modo escuro (`#4E7CB2` → `#8FB2FF`), o que muda a aparência do app inteiro, não só da tela inicial. Proposta: o PR de cores aplica a tabela inteira, com fotos de antes e depois das telas principais para o CEO aprovar. Alternativa menor: só os tokens novos mais `--muted-foreground` e `--destructive`.

---

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `src/lib/combinado/money.ts` | Centavos, divisão com arredondamento R22, parcelas |
| `src/lib/combinado/plan.ts` | Plano: contribuições e livre do plano por forma de divisão; limites R6 |
| `src/lib/combinado/invoice-month.ts` | Mês da fatura pelo vencimento (R9) |
| `src/lib/combinado/classify.ts` | Em que parte cada lançamento entra, de quem é e quem pagou (R7, R8, R10, R11, R12) |
| `src/lib/combinado/month.ts` | Livre agora (R13, R14), sobras e faltas (R17, R18) |
| `src/lib/combinado/index.ts` | Exporta só a API pública |
| `src/lib/combinado/__tests__/*.test.ts` | E1 a E7, R4, R6, R22 e as verificações da seção 8 |
| `supabase/migrations/20261227110000_couple_created_by.sql` | `couples.created_by` (decisão 3; só local até a aprovação). Roda antes do plano, que usa a coluna na R6 |
| `supabase/migrations/20261227120000_couple_plans.sql` | Tabela do plano, proposta e aceite |
| `supabase/migrations/20261227130000_transaction_parts.sql` | `transactions.part`, `owner_id` e parcela (`installment_index`/`count`), com preenchimento dos antigos |
| `supabase/tests/couple_created_by.test.sql`, `supabase/tests/couple_plans.test.sql`, `supabase/tests/transaction_parts.test.sql` | Permissões, inclusive pessoa de outro casal |
| `src/integrations/supabase/types.ts` | Tipos novos |
| `src/hooks/use-couple-plan.ts` | Ler plano ativo e pendente; propor; aceitar |
| `src/hooks/use-combinado.ts` | Junta plano, lançamentos, cartões e aportes do mês e chama o módulo |
| `src/routes/combinado.tsx` | Configurar as quatro partes e a forma de divisão |
| `src/components/combinado/*` | Componentes da seção 6.4 de `docs/nova-tela-inicial.md` (`MonthSelector`, `PartnerFreeCard`, `ExplainNumberDrawer`, `NextMonthUsageStrip`, `PlanPartsSummaryCard`, `RecentActivityList`, `HomeStateCard`) e a proposta pendente |
| `src/styles.css` | Cores com contraste AA (Task 1b) |
| `src/lib/__tests__/contrast.test.ts` | Lê `src/styles.css` e confere 4,5:1 nos pares de texto (Task 1b) |
| `src/components/transaction-modal.tsx` | Pergunta "do casal ou seu?" e a parte (substitui a divisão por gasto) |
| `src/routes/index.tsx` | Nova tela inicial (atrás de `VITE_ENABLE_COMBINADO`) |
| `src/lib/features.ts` | Chave `COMBINADO_ENABLED` |
| `src/routes/configuracoes.tsx` | Rendas e divisão passam a apontar para `/combinado` |
| `docs/estado-atual.md`, `docs/roadmap.md` | Atualizar ao fim |

---

### Task 0: Preparar e medir o ponto de partida

- [x] `npm ci`; `npx vitest run` e `npx tsc --noEmit` na `main` atual (059f9bb): anotar testes e erros.
- [x] `bash supabase/tests/run.sh` precisa de Postgres em `/usr/lib/postgresql`. Neste computador não há: instalar no WSL Ubuntu (`sudo apt install postgresql`) e rodar os testes dentro do WSL. A instalação pede a senha do WSL: **avisar o CEO antes**, para ele pedir ao fundador. Só é preciso a partir da Task 2; a Task 1 não depende disso.
- [x] Branch de trabalho: `claude/o-combinado`, a partir da `main`. Um PR por task de código (1, 1b, 2+3, 4, 5); a 1b sai de um branch próprio (`claude/cores-aa`).

### Task 1: Cálculo puro (sem tela, sem banco)

**Files:** Create `src/lib/combinado/{money,plan,invoice-month,classify,month,index}.ts` e os testes em `src/lib/combinado/__tests__/`.

**Interfaces (rascunho; os nomes podem mudar, o comportamento não):**

```ts
type Cents = number; // inteiro
type PersonId = string;
type DivisionModel = "proportional" | "equal" | "equal_leftover"; // proporcional, meio a meio, mesma sobra

type Plan = {
  people: [PersonId, PersonId];       // [quem criou o espaço, parceiro] — R22
  incomes: Record<PersonId, Cents>;
  fixed: Cents; daily: Cents; future: Cents;
  model: DivisionModel;
  activeSince: string;                // "YYYY-MM-DD": compras conjuntas parceladas depois disso estão "fora do plano" (R14)
};

// R4, R6
computePlan(plan): 
  | { status: "ok"; contribution: Record<PersonId, Cents>; free: Record<PersonId, Cents> }
  | { status: "no_income" }
  | { status: "short"; missing: Cents }
  | { status: "negative_free"; person: PersonId; free: Cents; suggestion: DivisionModel }; // Estado 2C: "começaria o mês em −R$ 500,00"

// R5: parte de cada um no que foge do plano
splitOverrun(plan, amount: Cents): Record<PersonId, Cents>;

// R9: mês em que a compra pesa (mês do vencimento)
invoiceMonth(purchaseDate: string, closingDay: number, dueDay: number): string; // "YYYY-MM"
// Lançamentos antigos guardam billing_date no mês do fechamento: converte sem reescrever o banco
dueMonthFromBillingDate(billingDate: string, closingDay: number, dueDay: number): string;

type Entry = {
  id: string;               // para listar no "De onde veio" quais lançamentos formam cada número
  amount: Cents;            // positivo = gasto; estorno negativo na mesma parte (R11)
  part: "fixed" | "daily" | "personal" | "goal" | "neutral";
  owner?: PersonId;         // obrigatório em "personal"
  payer?: PersonId;         // quem pagou (só para o acerto, R8)
  month: string;            // já no mês certo (cartão pelo vencimento)
  purchaseDate: string;     // "YYYY-MM-DD"
  installment?: { index: number; count: number; label: string }; // parcela 2 de 10 do "Sofá"
};

// R14 (decisão 2): Contas fixas do plano no mês = total combinado
// + parcelas 2..n de compras conjuntas parceladas feitas depois de plan.activeSince.
// A 1ª parcela dessas compras é estouro no mês dela.
plannedFixedForMonth(plan, entries, month): {
  total: Cents; base: Cents;
  autoInstallments: { label: string; index: number; count: number; amount: Cents }[]; // mostrado na tela
};

// R13, R14: o número principal
computeFreeNow({ plan, entries, month, carriedExcess /* zero nesta entrega (decisão 4) */, isFirstMonth }): {
  plannedFixed: ReturnType<typeof plannedFixedForMonth>;
  // overrunShare separado por parte: o "De onde veio" mostra uma linha para o Dia a dia e outra para as Contas fixas
  perPerson: Record<PersonId, { planFree, carried, overrunShare: { fixed: Cents; daily: Cents }, personal, freeNow, personalEntryIds: string[] }>;
  overrun: { fixed: Cents; daily: Cents };   // avaliados em separado
  parts: { fixed: { planned, used, entryIds }; daily: { planned, used, entryIds }; future: { planned, contributed, entryIds } }; // bloco "Combinado do casal"
  // "R$ X já usados de janeiro", quebrado em do casal e pessoal de cada um (painel R9)
  nextInvoiceUsed: { month: string; couple: Cents; perPerson: Record<PersonId, Cents>; entryIds: string[] };
  warnings: ("plan_short" | "negative_plan_free")[]; // parcelas automáticas podem fazer o plano não fechar
};

// R17, R18: usado nos testes E1–E5 agora; na tela só na entrega 4
closeMonth({ plan, entries, month, contributions /* aportes */, transfers, carriedExcess, isFirstMonth }): {
  leftover: Record<PersonId, Cents>;        // sobra do livre (≥ 0)
  excessToNextMonth: Record<PersonId, Cents>;
  partLeftover: { fixed: Cents; daily: Cents }; // sugestão para o Futuro
  missing: Record<PersonId, Cents>;         // "falta": > 0 transfere, < 0 recebe
  toFuture: Cents;
};
```

**Testes (escrever antes, ver falhar, implementar, ver passar):**

- [x] **R4:** os três exemplos da tabela (Ana 6.000, Beto 4.000, partes 6.000): proporcional 3.600/2.400 e livre 2.400/1.600; meio a meio 3.000/3.000 e 3.000/1.000; mesma sobra 4.000/2.000 e 2.000/2.000.
- [x] **R6:** partes acima da renda → `short` com o valor; 6.000 e 2.500 meio a meio → `negative_free` com sugestão; uma renda zero → sugere `equal_leftover`, e a contribuição negativa é aceita; nenhuma renda → `no_income`.
- [x] **R22:** R$ 100,01 em 60/40 → 60,01 para quem criou e 40,00 para o outro; R$ 1.000 em 3x → 333,34 + 333,33 + 333,33.
- [x] **E1** (sobra): sobras 150/300; faltas 350/1.200; Futuro 1.550 (1.000 + 100 do Dia a dia + 150 + 300).
- [x] **E2** (um pagou quase tudo): faltas −550/2.100.
- [x] **E3** (estouro e excesso): estouro 200 → 120/80; Ana sobra 30; Beto −180 e começa o mês seguinte com 1.420; faltas 350/680; Futuro 1.030.
- [x] **E4** (conta fixa mais cara): excesso 100 → 60/40; sobras 340/60; Futuro 1.400.
- [x] **E5** (pagou algo do outro): livre de Beto cai 200; falta de Beto 200 e de Ana −200.
- [x] **E6** (mesma sobra com estouro): 2.000 → 1.900 para cada um.
- [x] **E7** (cartão): compra 10/12, fechamento 25, vencimento 05 → `2027-01`; compra 25/12 → `2027-02`; pagamento da fatura (`neutral`) não muda nenhum livre. Caso extra: vencimento depois do fechamento no mesmo mês (fecha 05, vence 15).
- [x] **R14:** sobra no Dia a dia não cobre estouro nas Contas fixas.
- [x] **R14 com parcelas (decisão 2):** base do E1, sofá conjunto de R$ 3.000 em 10x comprado depois do aceite. Mês da 1ª parcela: estouro de 300 nas Contas fixas, 180 de Ana e 120 de Beto. Mês da 2ª: Contas fixas do plano 3.800, livre do plano Ana 2.220 e Beto 1.480, sem estouro, e `autoInstallments` lista "Sofá 2/10, R$ 300". Parcelado comprado **antes** do aceite não entra automaticamente. Parcelas que fazem o plano não fechar geram `warnings`, sem esconder o número.
- [x] **R13 com `carriedExcess`:** o campo reduz o livre de quem trouxe excesso (pronto para a entrega 4); a tela desta entrega passa zero.
- [x] **R21:** no primeiro mês, `carriedExcess` é ignorado e `excessToNextMonth` sai zerado.
- [x] **Verificações da seção 8**, rodadas sobre todos os exemplos: soma das contribuições = Contas fixas + Dia a dia + Futuro; soma das faltas = o que ainda vai para o Futuro; para quem não passou do livre e não usou outra fatura, falta = renda que restou.
- [x] Os casos de teste do Especialista financeiro, quando chegarem, entram aqui como tabela de casos (`it.each`) sem mudar a API.

Entrega desta task: PR pequeno, só `src/lib/combinado`. Pode ir para a `main` sozinho (não muda nada para o usuário).

### Task 1b: Cores com contraste AA (PR pequeno e separado; decisão 9)

**Files:** Modify `src/styles.css`; Create `src/lib/__tests__/contrast.test.ts`. Não depende das outras tasks nem do banco.

Medido em 25/12/2026 (fórmula WCAG 2.1): `--muted-foreground` atual dá 4,33:1 sobre branco e 3,56:1 sobre `--muted`; texto branco sobre `--destructive` dá 3,63:1. Os pares propostos na seção 6.1 de `docs/nova-tela-inicial.md` dão de 5,39:1 a 17,07:1 (claro) e de 6,25:1 a 16,87:1 (escuro).

- [ ] Teste primeiro: `contrast.test.ts` lê `src/styles.css`, pega os valores de `:root` e `.dark` e confere ≥ 4,5:1 em cada par de texto da tabela 6.1 (incluindo `--muted-foreground` sobre `--card`, `--background` e `--muted`, e `--destructive-foreground` sobre `--destructive`). Falha com a paleta atual.
- [ ] Gravar as cores em HEX (o arquivo já usa HEX; o teste não precisa entender `oklch`).
- [ ] Novos tokens no `:root`, no `.dark` e no `@theme inline`: `free-positive`, `warning`, `negative`, `partner-a`, `partner-b` e os `-bg` de cada um. `--destructive` passa a usar o valor de `--negative`.
- [ ] Alcance conforme a pergunta aberta 7. Fotos de antes e depois de Início, Lançamentos, Metas e Configurações, nos modos claro e escuro, para o CEO.
- [ ] `npx vitest run` sem quebrar nada.

### Task 2: Plano do casal no banco (migration + RLS) — feita (local)

**Como ficou (com a revisão do QA, itens 1 e 2):**
- [x] `couples.created_by` em migration própria (`20261227110000`), com `GRANT SELECT (created_by)` para `authenticated` e sem `UPDATE`. Preenchimento: membro com o perfil mais antigo; casal sem membros fica nulo.
- [x] `couple_plans` só de leitura para o casal (RLS `couple_id = get_my_couple_id()`); nada de `INSERT/UPDATE/DELETE` direto, nem para anon.
- [x] Aceitar um plano que começa no mês seguinte **não** apaga o plano do mês atual: só os ativos com `starts_month >=` o novo viram `superseded`. `get_couple_plan_for_month(mês)` devolve o ativo mais recente que já começou.
- [x] Nova proposta substitui a pendente (`superseded`); quem propôs pode cancelar e o parceiro pode recusar (`reject_couple_plan`). Proposta errada não trava o casal.
- [x] Validações no servidor: valores inteiros de 0 a 2^53−1, modelo da lista, mês de início no dia 1 e não no passado (também ao aceitar), rendas com exatamente os dois membros, renda total > 0, plano ≤ renda e sobra não negativa para os dois (R6, com o centavo extra de quem criou, R22).
- [x] Mês atual calculado no fuso `America/Sao_Paulo`. Códigos de erro em inglês (`plan exceeds income` etc.); a tela traduz na Task 4.
- [ ] Fica para a Task 4: copiar o plano aceito para `couples.settings` (o acerto antigo ainda lê de lá; QA item 6). **Pergunta ao CEO:** "Mesma sobra" (`equal_leftover`) não existe em `settings.divisionModel`, e um plano aceito para o mês seguinte não deveria mudar o acerto deste mês. Copiar só quando o plano começa no mês atual, com `equal`/`equal_leftover` → `fixed` (meio a meio)?
- Correção: podem existir **dois** planos `active` (o deste mês e um aceito para um mês seguinte). O índice único é por `(couple_id, starts_month)`. A tela usa sempre `get_couple_plan_for_month`.

**Files:** Create `supabase/migrations/20261227120000_couple_plans.sql`, `supabase/tests/couple_plans.test.sql`; Modify `src/integrations/supabase/types.ts`.

- Tabela `couple_plans`: `id`, `couple_id`, `starts_month date` (dia 1), `model` (`proportional | equal | equal_leftover`), `fixed_cents`, `daily_cents`, `future_cents` (`bigint >= 0`), `incomes jsonb` (id do perfil → centavos, exatamente os dois membros), `status` (`proposed | active | superseded | rejected`), `proposed_by`, `accepted_by`, `created_at`, `accepted_at`.
  Índice único parcial: um `active` por mês de início e um `proposed` por casal.
- RLS ligada; `REVOKE ALL` de `anon` e `authenticated`; `GRANT SELECT` para `authenticated` com política `couple_id = get_my_couple_id()`. Sem INSERT/UPDATE direto.
- Funções `propose_couple_plan(...)`, `accept_couple_plan(plan_id)`, `reject_couple_plan(plan_id)`: `SECURITY DEFINER`, `SET search_path = ''`, conferem `get_my_couple_id()`, validam valores (inteiros, não negativos, sem NaN), recusam aceitar a própria proposta e recusam casal com um só membro. Aceitar marca o plano ativo anterior como `superseded`. `REVOKE EXECUTE ... FROM PUBLIC, anon`.
- Testes SQL (como `goal_contributions.test.sql`): A propõe e B aceita; A não aceita a própria proposta; **C não vê, não propõe e não aceita o plano de A e B, nem com o id**; B não altera a tabela diretamente; valor negativo ou NaN é recusado; um só membro não ativa; os dois membros veem o mesmo plano.

### Task 3: Parte e dono de cada lançamento (migration) — feita (local)

**Files:** Create `supabase/migrations/20261227130000_transaction_parts.sql`, `supabase/tests/transaction_parts.test.sql`. (`couples.created_by` foi para a Task 2, em `20261227110000`.)

**Como ficou (com a revisão do QA, itens 4 e 6):**
- [x] Colunas opcionais `part`, `owner_id`, `installment_index`, `installment_count`; parcela exige os dois campos juntos e `1 <= i <= n`.
- [x] Gatilhos `WHEN (NEW.owner_id IS NOT NULL)`: no `INSERT`, e no `UPDATE` só quando o dono ou o casal mudam. Assim, editar outro campo de um gasto antigo não quebra se o dono saiu do casal. Rollback: `DROP TRIGGER IF EXISTS transactions_owner_insert/transactions_owner_update`. (Trocados em `20261227140000`: agora também disparam com `part` preenchido.)
- [x] Preenchimento: recorrente = `is_recurring OR recurrence_parent_id IS NOT NULL`; parcelado = sufixo "(i/n)" válido com n ≥ 2; `Entrada` com categoria `Reembolso` fica nula (R11); pagamento de fatura (mesmo padrão de `suggest.ts`) fica nulo (R10), porque em `transactions` não há marca inequívoca; `Individual` cujo responsável não é do casal fica nulo; tipo ou divisão desconhecidos ficam nulos. Rodar de novo não muda nada.
- [x] (QA das Tasks 2 e 3, item 2) Em vez de mudar cada tela, o banco preenche (`20261227150000_transaction_derive_part.sql`): gatilho `BEFORE INSERT` deriva `part`, `owner_id` e a parcela "(i/n)" quando a tela não manda; filho de recorrência copia da mãe do mesmo casal; `BEFORE UPDATE OF division, type, goal_id` deriva de novo, salvo se a mesma gravação mandou `part` ou `owner_id`. Vale para o modal, as recorrências e `confirm_import_items`, com a chave desligada. `backfill_transaction_parts()` (só `service_role`) pode rodar de novo; rodar antes de ligar a chave.
- [x] (QA item 1) `20261227140000_transaction_owner_rules.sql`: `personal` exige dono do casal; outra parte limpa o dono; dono que sai do casal deixa o gasto com `part` nulo ("Revisar"). Teste de `anon` em `transactions`.
- Nota da Task 1 (A3): o módulo mantém `purchaseDate > activeSince` (compra no dia do início do plano conta como anterior ao plano). Se for barato, a tela da Task 4 avisa o caso do mesmo dia.

- `transactions.part text NULL CHECK (part IN ('fixed','daily','personal','goal','neutral'))` e `transactions.owner_id uuid NULL REFERENCES profiles(id) ON DELETE SET NULL`. Colunas novas e opcionais: as telas antigas continuam funcionando.
- `transactions.installment_index` e `installment_count` (`smallint NULL`, `1 <= index <= count`), preenchidos a partir do sufixo "(i/n)" que o app já grava na descrição. O `transaction-modal` passa a gravar os dois campos. Necessário para a decisão 2 (R14).
- Preenchimento dos lançamentos antigos (só onde `part` é nulo): `goal_id` preenchido → `goal`; `division = 'Individual'` → `personal` com `owner_id = responsible_id`; conjunto recorrente ou parcelado → `fixed`; outro conjunto → `daily`; `Entrada` e pagamento de fatura → `neutral`. O que não se encaixar fica nulo e aparece em "Revisar".
- Gatilho ou `CHECK` via função: `owner_id`, quando preenchido, precisa ser membro do mesmo casal do lançamento.
- Testes SQL: A marca um gasto como pessoal de B (E5) e funciona; **A não consegue marcar `owner_id` = C**; **C não altera `part` nem `owner_id` de lançamento de A e B**; o preenchimento classifica um exemplo de cada caso.
- `couples.created_by` (decisão 3): `DEFAULT auth.uid()` (funciona dentro de `create_couple`, sem reescrever a função); nos casais existentes, o membro com o perfil mais antigo (`profiles.created_at`). Testes: casal novo grava quem criou; C não lê o valor de A e B; ninguém altera a coluna depois (fora do `GRANT UPDATE (settings)`). **Só local** até o CEO pedir a aprovação do fundador.

### Task 4: Configuração das quatro partes e lançamento "do casal ou seu?"

**Files:** Create `src/hooks/use-couple-plan.ts`, `src/routes/combinado.tsx`, `src/components/combinado/plan-form.tsx`, `src/components/combinado/pending-plan-banner.tsx`; Modify `src/components/transaction-modal.tsx`, `src/routes/configuracoes.tsx`, `src/lib/features.ts`. Tests em `src/hooks/__tests__/` e `src/components/__tests__/`.

- [x] `use-couple-plan.ts`: plano do mês por `get_couple_plan_for_month` (mês de Brasília, `monthInSaoPaulo`), próximo plano aceito à parte, proposta pendente com `describeProposal` (vencida: "reenviar para este mês" ou "dispensar", para os dois). Erros por `translateCombinadoError`.
- [x] `transaction-modal`: erro ao salvar em português.
- [x] Tela `/combinado`: rendas dos dois, forma de divisão (as três, cada uma com o livre resultante calculado por `computePlan`, como na tabela da R4), valores de Contas fixas, Dia a dia e Futuro, e o livre do casal (R1). Mostra "faltam R$ X" e a sugestão da R6 e não deixa propor.
- [x] Renda zero (decisão 6): só aceita depois de uma confirmação explícita ("Beto está sem renda este mês?") e então sugere "Mesma sobra". Campo vazio não vira zero.
- [x] "Propor ao parceiro" grava a proposta; o parceiro vê um aviso na tela inicial com o novo livre de cada um e "Aceitar" / "Recusar" (R2). Vale a partir do mês seguinte, salvo se escolherem o atual.
- [x] `transaction-modal`: troca "Divisão" por "Do casal ou seu?". Do casal → "Conta fixa" ou "Dia a dia" (padrão: conta fixa se recorrente ou parcelado); Seu → de quem é (eu / parceiro). "Quem pagou" continua. Grava `part` e `owner_id`; mantém `division` preenchido para as telas antigas ("Proporcional" se o plano é proporcional, senão "Conjunta 50/50"; pessoal → "Individual"). Entradas (receitas) não perguntam.
- [x] Configurações: cartão "Nosso combinado" com o modelo ativo e o botão para `/combinado`. O bloco antigo de rendas e divisão continua lá enquanto o acerto antigo ler de `couples.settings`.
- [x] Testes: proposta não fecha sem os dois (banner e SQL); erro de gravação mostra erro em português; o modal grava a parte certa nos casos do R7.
- [ ] Copiar o plano aceito para `couples.settings`: aguardando resposta do CEO (ver Task 2).

### Task 5: Nova tela inicial com o livre de cada um

**Spec:** `docs/nova-tela-inicial.md` (seções 2 a 6), com as decisões 4, 5, 7 e 8 e as respostas às perguntas abertas.

**Files:** Create `src/hooks/use-combinado.ts`, `src/components/combinado/{month-selector,partner-free-card,explain-number-drawer,next-month-usage-strip,plan-parts-summary-card,recent-activity-list,home-state-card,home-combinado}.tsx`; Modify `src/routes/index.tsx` (só escolhe entre a tela antiga e `HomeCombinado` pela chave). Tests em `src/hooks/__tests__/use-combinado.test.tsx` e `src/components/__tests__/home-combinado.test.tsx`.

Primeira versão feita em 25/12/2026, atrás da chave (componentes num arquivo só, `home-combinado.tsx`, mais `explain-number-drawer.tsx` e `from-rows.ts`).

- [x] `use-combinado(month)`: busca plano ativo, lançamentos do mês e do mês seguinte (para a faixa R9), cartões (`closing_day`, `due_day`) e aportes (`goal_contributions`); converte para `Entry` (cartão pelo vencimento com `dueMonthFromBillingDate`) e chama `computeFreeNow`. Nenhuma conta de dinheiro no hook ou nos componentes além da conversão e da formatação.
- [x] Ordem dos blocos (seção 2): cabeçalho do mês com o chip "X itens para revisar" (só se > 0) → dois cartões de livre → faixa "já usados de janeiro" (só se > 0) → "Combinado do casal" com três linhas independentes → "+ Registrar gasto" → 3 a 5 últimos lançamentos.
- [~] "De onde veio": feito como Sheet (lateral) em todas as telas, com a conta linha a linha (sem linhas zeradas) e a lista dos gastos pessoais. Só leitura. **Falta:** Drawer no mobile e a lista de lançamentos das Contas fixas e do Dia a dia.
- [x] Contas fixas com parcela automática à vista (decisão 2, pergunta aberta 6): subtexto `R$ 3.500,00 + R$ 300,00 do Sofá (parcela 2 de 10)`.
- [~] Os 6 estados: (1) com a variante de parceiro que não entrou, (3), (4), (5) e (6) feitos; (2) só o caso "sem renda" (`no_income`). **Falta:** variantes A, B e C do estado 2 e a nota de "primeiro mês" do estado 5 (pergunta aberta 1). Extra provisório: mês só com lançamentos sem parte pede "Revisar lançamentos" antes de mostrar livre.
- [ ] Acessibilidade da seção 6.3: não auditada. Valores usam `tabular-nums` e o estado negativo tem selo e ícone, mas alvos de 44px e foco não foram conferidos.
- [x] O "Saldo Total", os outros 3 cartões contábeis e o gráfico saem da tela inicial quando a chave está ligada.
- [x] A navegação não muda (o item do menu continua "Dashboard", decisão 8). O título da aba vira "Início | CoupleDin"; a tela nova não tem título "Dashboard".

**Testes (escrever antes, ver falhar, implementar, ver passar):**

- [x] Os dois parceiros recebem exatamente os mesmos números e textos para os mesmos dados (R3).
- [~] Um teste por estado (1, 2 sem renda, 3, 4, 5 e 6). Estado 2: nenhum valor "R$" no lugar do livre.
- [x] Estado 6: "Passou R$ 200,00", "Inclui −R$ 120,00 do estouro do Dia a dia" e "−R$ 80,00"; Contas fixas abaixo do previsto não mostram "compensado".
- [x] "De onde veio": a soma das linhas é igual ao número do cartão (Ana, E3).
- [x] Faixa R9: compra no cartão que vence no mês seguinte aparece na faixa e não reduz o livre de hoje (E7); some quando o valor é zero.
- [x] Mês com só lançamentos antigos sem `part` mostra o aviso "Revisar" em vez de um número errado.
- [x] Chave desligada: a tela antiga continua igual (os testes atuais passam sem mudança).

### Task 6: Publicação

Ordem (a Vercel publica a `main` em produção sozinha):

1. PR da Task 1 (só cálculo) → `main`. Sem efeito para o usuário.
   PR da Task 1b (cores) a qualquer momento, depois de o CEO aprovar as fotos de antes e depois: muda a aparência de todo o app assim que entra na `main`.
2. PR das Tasks 2 e 3 (migrações e tipos). Testes SQL passando localmente. **Aprovação do fundador** para aplicar no banco real; aplicar; rodar os testes de permissão lá, sem deixar dados. Só depois o merge na `main`.
3. PR da Task 4 com `VITE_ENABLE_COMBINADO` desligado em produção.
4. PR da Task 5, ainda desligado. Teste pela tela no preview da Vercel com duas contas de teste e uma terceira de outro casal.
   Antes de ligar a chave: `SELECT public.backfill_transaction_parts();` com a chave de serviço (pega o que entrou entre a migração e hoje).
   Rollback dos gatilhos novos: `DROP TRIGGER IF EXISTS transactions_derive_part_insert ON public.transactions; DROP TRIGGER IF EXISTS transactions_derive_part_update ON public.transactions;` e, se preciso, `transactions_owner_insert` e `transactions_owner_update`.
5. **Aprovação do fundador** para ligar a chave em produção. Atualizar `docs/estado-atual.md` e `docs/roadmap.md`.

## Riscos

| Risco | Efeito | Como reduzir |
|---|---|---|
| Lançamentos antigos mal classificados pelo preenchimento | Livre errado já no primeiro dia | Preenchimento conservador; o que não se encaixa vai para "Revisar"; primeiro mês é de adaptação (R21) |
| Mês do cartão diferente entre telas (novo: vencimento; antigas: fechamento) | Números que não batem entre Início e Cartões | Rótulo "pesa em janeiro" na tela nova; trocar as antigas na entrega 4 |
| Rendas em dois lugares (`couples.settings` e `couple_plans`) | Acerto antigo (Relatórios) pode divergir do livre, principalmente com "Mesma sobra" | Decisão 5: o acerto antigo não muda; a tela nova fica atrás da chave até a entrega 4 refazer o acerto |
| Parcelas entram sozinhas nas Contas fixas (decisão 2) | Livre do plano cai sem o casal perceber | Mostrar cada parcela automática na tela inicial e avisar quando o plano deixa de fechar |
| Preenchimento de parcelas pela descrição "(i/n)" | Descrição editada à mão perde a parcela | Sem sufixo válido, fica sem parcela e conta como Conta fixa comum |
| Funções `SECURITY DEFINER` novas | Brecha entre casais se a checagem falhar | `search_path = ''`, checagem explícita do casal, testes com a pessoa C, revisão do QA |
| Merge na `main` publica direto em produção | Tela nova quebrada para todos | Chave desligada por padrão; migrações aplicadas antes do merge do código que as usa |
| Testes SQL não rodam neste Windows | Entrega sem teste de permissão | Postgres no WSL (Task 0); se não der, rodar no ambiente onde a Base foi testada |
| Arredondamento em reais (`numeric`) no banco vs centavos no módulo | Diferença de 1 centavo | Conversão única na borda (`toCents`), com teste |
| Cores novas (Task 1b) mudam todas as telas, não só a inicial | Telas antigas com contraste ou aparência estranha | Teste de contraste automático e fotos de antes e depois antes do merge |
| Textos da especificação que prometem o fechamento do mês | Casal espera um desconto em janeiro que não acontece | Perguntas abertas 1 e 3; textos ligados ao fechamento só na entrega 4 |
| `index.tsx` tem 964 linhas | Mudança grande e difícil de revisar | Nova tela em componentes próprios; `index.tsx` só escolhe qual mostrar |

## Review Focus (para o QA)

1. Pessoa de outro casal com o id de um plano ou lançamento: recusada (Tasks 2 e 3).
2. Quem propôs não consegue aceitar a própria proposta (Task 2).
3. E1 a E7 e as verificações da seção 8 passam sem tolerância de centavos (Task 1).
4. Compra no cartão para a próxima fatura não reduz o livre deste mês (Task 5).
5. Os dois parceiros veem exatamente os mesmos números (Task 5).
6. Os 6 estados da tela inicial usam os textos de `docs/nova-tela-inicial.md` e nenhum mostra livre falso (Task 5).
7. Todos os pares de texto passam de 4,5:1 nos modos claro e escuro (Task 1b).

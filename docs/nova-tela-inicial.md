> **Situação (25/12/2026):** especificação do Designer, aceita pelo CEO como base da tela inicial da entrega O Combinado
> (plano: `docs/superpowers/plans/2026-12-25-o-combinado.md`, Task 5).
> - **Aceito:** cartões de livre por pessoa, faixa "já usados de janeiro", resumo das três partes independentes, painel "De onde veio", os 6 estados e os textos.
> - **Aceito, em PR pequeno separado:** os novos tokens de cor com contraste AA (seção 6.1).
> - **Fora desta entrega:** a troca da navegação para 4 destinos (seção 2, "Simplificação da navegação", e a barra inferior do esboço mobile).
> - Pontos que ainda dependem do CEO estão no plano, seção "Tela inicial: perguntas abertas".
# Proposta de Design: Nova Tela Inicial do CoupleDin

**Autor:** Designer CoupleDin · **Data:** 25/12/2026  
**Referências verificadas (somente leitura):** `docs/regras-do-combinado.md` (Seções 1, 2, 5, R1–R22), `AGENTS.md`, `docs/estado-atual.md`, `src/routes/index.tsx`, `src/components/layout-dashboard.tsx`, `src/styles.css` (branch `origin/claude/focused-hawking-nviota`).

---

## 1. Objetivo da tela

Fazer o casal abrir o app e responder **em menos de 3 segundos**:

> **"Quanto cada um de nós ainda tem livre neste mês sem descumprir o combinado?"**

### O que muda em relação à tela atual (`src/routes/index.tsx`)
- **Saem:** os 4 cards contábeis (*Saldo Total*, *Entradas do Mês*, *Débitos*, *Faturas a pagar — Histórico Total*) e o gráfico *Fluxo de Caixa* de 6 meses. Eles misturam saldo bancário com orçamento e contradizem o conceito de livre (Seção 1 e Seção 9 de `regras-do-combinado.md`).
- **Entram:** dois cartões protagonistas de mesmo peso (o **livre de cada pessoa** no mês), a faixa de compras no cartão que já pesam no mês seguinte (**R9**), o resumo independente das outras três partes do combinado (**Dia a dia**, **Contas fixas** e **Futuro** — Seção 2 e **R14**), a explicação **"De onde veio"** para cada número e uma lista curta dos últimos lançamentos.
- **Limites respeitados:** sem IA generativa; os dois parceiros veem exatamente os mesmos valores (**R3**); zero limites por categoria; zero comentários, alertas moralistas ou comparações sobre gastos pessoais; todo número abre sua conta linha a linha.

---

## 2. Conteúdo em ordem de importância

| Ordem | Bloco | Papel na tela | Regra atendida |
|---|---|---|---|
| **1** | **Cabeçalho do mês + pendências** | Mostra o mês atual (`Dezembro 2026`) com setas `<` `>`. Só exibe o chip `"X para revisar"` quando houver importações/faturas pendentes. | R10, navegação enxuta |
| **2** | **Livre de cada pessoa (Protagonista)** | Dois cartões irmãos (um para cada parceiro), acima da dobra no mobile. Um único número grande por cartão, referência do valor combinado, nota factual caso haja desconto de estouro/mês anterior e botão `"Ver de onde veio"`. | Seção 1, R3, R13 |
| **3** | **Faixa do próximo mês no cartão** *(condicional)* | Só aparece se houver compras na fatura com vencimento no mês seguinte: `"R$ X já usados de janeiro"`. Ao tocar, mostra quais compras entram na próxima fatura. | R9 |
| **4** | **As outras 3 partes do Combinado** | Cartão compacto com três linhas **independentes**: **Dia a dia**, **Contas fixas** e **Futuro**. Nunca soma Dia a dia + Contas fixas numa barra única (sobra de uma não cobre estouro da outra). Cada linha abre seu `"De onde veio"`. | Seção 2, R12, R14 |
| **5** | **Ação rápida: `+ Registrar gasto`** | Botão primário acessível no polegar (mobile) ou no topo direito (desktop). Abre o fluxo de lançamento começando pela pergunta `"Do casal ou seu?"`. | R7 |
| **6** | **Últimos lançamentos (3 a 5 itens)** | Lista limpa com descrição, data curta, valor e etiqueta da parte (`Dia a dia`, `Contas fixas`, `Livre · Ana`, `Futuro`). Sem peso de extrato bancário e sem metas por categoria. | R3, R7, R8 |

### Como funciona o "De onde veio" (explicabilidade obrigatória)
Ao tocar em **qualquer cartão ou linha numérica**, abre um **Drawer** (mobile, vindo de baixo) ou **Sheet** (desktop, lateral direita) com a conta determinística em português simples + a lista dos lançamentos que formam aquele valor:
- **Livre de [Nome] (R13):**
  1. `Livre combinado no plano` → `+ R$ 2.400,00`
  2. `Excesso trazido de [mês anterior]` *(só exibe se > 0)* → `− R$ 180,00`
  3. `Sua parte no estouro do Dia a dia` *(só exibe se > 0)* → `− R$ 120,00`
  4. `Sua parte no estouro das Contas fixas` *(só exibe se > 0)* → `− R$ 60,00`
  5. `Seus gastos pessoais em [mês]` *(nota: inclui parcelas e assinaturas pessoais já descontadas no dia 1)* → `− R$ 1.040,00`
  6. **Linha final:** `Livre agora` → `R$ 1.240,00`
  7. Lista dos gastos pessoais do mês (dono pode editar; parceiro apenas visualiza, conforme R3).
- **Dia a dia (R14):** `Reservado no plano` − `Gasto no mês` = `Resta` (ou `Passou R$ X`, seguido de `"Dividido no livre: −R$ Y de [Nome A] e −R$ Z de [Nome B]"` conforme R5) + lista de gastos do Dia a dia.
- **Contas fixas (R14):** `Previsto no plano` vs. `Registrado no mês` (contas + parcelas conjuntas). Se houver estouro ou parcela fora do plano, mostra a divisão do excesso entre os dois.
- **Futuro (R12):** `Combinado no mês` + `Já aportado no mês` + lista de aportes (`goal_contributions`), deixando claro que aportes não entram como saldo disponível.
- **Próximo mês (R9):** total já comprometido na fatura que vence no mês seguinte, quebrado em `Do casal` e `Pessoais de [Nome A]` / `Pessoais de [Nome B]`, com lista das compras.

### Simplificação da navegação (poucos menus)
Hoje a sidebar tem 8 itens no mesmo nível (*Dashboard, Revisar, Lançamentos, Cartões, Investimentos, Metas, Relatórios, Configurações*). Proposta compatível com as rotas atuais:
- **Mobile (barra inferior fixa com 4 destinos, altura 64px, alvos ≥ 44px):**
  1. **Início** (`/`)
  2. **Lançamentos** (`/transacoes`)
  3. **Futuro** (`/metas` e `/investimentos` agrupados ou acesso direto)
  4. **Combinado** (`/configuracoes` + atalho para Cartões, Revisar e Relatórios)
- **Desktop (sidebar enxuta):** 4 itens principais no topo (*Início, Lançamentos, Futuro, Combinado*) e um separador discreto para secundários (*Revisar* com contador quando > 0, *Cartões*, *Relatórios*). O título `"Dashboard"` na navegação passa a ser `"Início"`.

---

## 3. Textos exatos em português

> Vocabulário fixo: **livre**, **combinado**, **dia a dia**, **contas fixas**, **futuro**.  
> Sem jargão contábil ("débitos", "fluxo de caixa", "receita líquida", "saldo total") e sem julgamentos pessoais.

### Cabeçalho e navegação
- Título da página (`<title>`): `Início | CoupleDin`
- Seletor de mês (aria-label): `Mês anterior` / `Próximo mês` · rótulo: `Dezembro 2026`
- Aviso condicional de pendências (R10): `3 itens para revisar` (botão clicável → `/revisar`)
- Ação principal: `+ Registrar gasto`

### Cards principais — Livre de cada pessoa
- Título da seção (discreto): `Livre neste mês`
- Rótulo do card (usuário atual): `Livre de Ana` + tag discreta `Você`
- Rótulo do card (parceiro): `Livre de Beto`
- Valor principal (positivo): `R$ 1.240,00`
- Sublinha padrão: `de R$ 2.400,00 combinados`
- Linha factual opcional (quando houver estouro do casal): `Inclui −R$ 120,00 do estouro do Dia a dia` *(ou `das Contas fixas`)*
- Linha factual opcional (quando houver excesso trazido do mês anterior): `Inclui −R$ 180,00 trazidos de novembro`
- Ação do card: `Ver de onde veio`

### Faixa do cartão no próximo mês (R9)
- Texto principal: `R$ 420,00 já usados de janeiro`
- Subtexto: `Compras no cartão com vencimento em janeiro. Não entram no livre de hoje.`
- Ação: `Ver compras`

### Bloco "Combinado do casal" (as outras 3 partes)
- Título da seção: `Combinado do casal`
- Link secundário: `Ajustar combinado` → `/configuracoes`
- **Linha 1 — Dia a dia:**
  - Normal: `Dia a dia` · `Restam R$ 420,00` · subtexto `R$ 1.080,00 usados de R$ 1.500,00`
  - Zerado exato: `Dia a dia` · `R$ 0,00 restantes` · subtexto `R$ 1.500,00 usados de R$ 1.500,00`
  - Estouro (ver Estado 6): `Dia a dia` · selo `Passou R$ 200,00` · subtexto `R$ 1.700,00 usados de R$ 1.500,00 · Já descontado do livre (−R$ 120,00 de Ana · −R$ 80,00 de Beto)`
- **Linha 2 — Contas fixas:**
  - Normal: `Contas fixas` · `R$ 3.500,00 previstos` · subtexto `R$ 2.900,00 pagos até agora`
  - Estouro: `Contas fixas` · selo `Passou R$ 100,00` · subtexto `R$ 3.600,00 de R$ 3.500,00 previstos · Já descontado do livre (−R$ 60,00 de Ana · −R$ 40,00 de Beto)`
- **Linha 3 — Futuro:**
  - Normal: `Futuro` · `R$ 1.000,00 combinados` · subtexto `R$ 600,00 já aportados neste mês`
  - Completo: `Futuro` · `R$ 1.000,00 aportados` · subtexto `Combinado do mês concluído`

### Drawer / Sheet "De onde veio" (Livre de [Nome])
- Título: `De onde veio o livre de Ana`
- Subtítulo: `Dezembro 2026 · Os dois veem os mesmos valores`
- Linhas da conta:
  - `Livre combinado no plano` → `R$ 2.400,00`
  - `Excesso trazido de novembro` *(condicional)* → `− R$ 180,00`
  - `Sua parte no estouro do Dia a dia (60%)` *(condicional)* → `− R$ 120,00`
  - `Sua parte no estouro das Contas fixas (60%)` *(condicional)* → `− R$ 60,00`
  - `Gastos pessoais de Ana em dezembro` → `− R$ 1.040,00`
  - Nota abaixo da linha de gastos pessoais: `Inclui parcelas e assinaturas pessoais já descontadas no dia 1.`
  - Total: `Livre agora` → `R$ 1.240,00`
- Seção abaixo: `Gastos pessoais neste mês` (lista com descrição, data e valor; se pago pelo outro parceiro, selo neutro `Pago por Beto · entra no acerto`).
- Estado vazio da lista pessoal: `Nenhum gasto pessoal registrado neste mês.`

### Últimos lançamentos
- Título da seção: `Últimos lançamentos`
- Ação: `Ver todos` → `/transacoes`
- Etiquetas de parte: `Dia a dia` · `Contas fixas` · `Livre · Ana` · `Livre · Beto` · `Futuro`
- Estado vazio (com plano ativo, mas sem gastos ainda):
  - Título: `Nenhum gasto registrado em dezembro`
  - Texto: `Quando vocês registrarem uma compra, ela aparece aqui e atualiza o livre na hora.`
  - Botão: `+ Registrar primeiro gasto`

---

## 4. Os 6 estados obrigatórios

### Estado 1 — Vazio sem plano (nenhuma renda informada — R6)
**Quando ocorre:** o casal criou o espaço e ainda não montou o combinado.  
**Princípio:** estado vazio que ensina em segundos, sem inventar números reais.
- **Título:** `Combinem o mês para ver o livre de cada um`
- **Subtítulo:** `Com as rendas e as três partes do casal (Contas fixas, Dia a dia e Futuro), o CoupleDin calcula quanto sobra livre para cada pessoa.`
- **Bloco educativo (3 passos curtos):**
  1. `1. Informem as rendas e como dividir`
  2. `2. Definam Contas fixas, Dia a dia e Futuro`
  3. `3. Veja na hora quanto cada um tem livre no mês`
- **Prévia ilustrativa rotulada** *(sutil, em opacidade reduzida com selo `Exemplo`)*: mostra dois mini-cards ilustrativos (`Livre de Ana · R$ 2.400` / `Livre de Beto · R$ 1.600`) para ensinar visualmente o resultado sem parecer dado real.
- **CTA principal (altura ≥ 48px):** `Montar nosso combinado` → `/configuracoes`
- **Variante — Parceiro ainda não entrou no espaço:**
  - Banner acima do CTA: `Aguardando seu parceiro entrar no espaço`
  - Subtexto: `Você já pode informar sua renda e estimar as partes do casal. A renda do parceiro libera assim que ele aceitar o convite. Os dois veem todos os gastos.` (respeitando `docs/estado-atual.md` e R3).
  - Botão secundário: `Compartilhar convite` → `/invite`

### Estado 2 — Plano incompleto
**Quando ocorre:** o combinado foi iniciado, mas ainda não pode ser ativado (falta a renda do parceiro, faltam valores das partes, ou viola um limite da R6).  
**Regra visual:** **nunca** exibe um valor de "Livre" falso ou zerado enganoso. Mostra um cartão de pendência claro no lugar dos cards de Livre.
- **Subcaso A — Faltam dados básicos (ex.: falta segunda renda ou valores das partes):**
  - Título: `Falta pouco para liberar o livre de vocês`
  - Checklist de status (com ícone de feito/pendente):
    - `✓ Renda de Ana informada`
    - `○ Falta a renda de Beto` *(ou `○ Aguardando Beto entrar no espaço`)*
    - `○ Definir Contas fixas, Dia a dia e Futuro`
  - CTA principal: `Continuar combinado` → `/configuracoes`
- **Subcaso B — Faltam recursos no plano (R6: três partes > rendas):**
  - Título: `O combinado ainda não fecha`
  - Texto: `Faltam R$ 450,00 para cobrir Contas fixas, Dia a dia e Futuro com as rendas atuais.`
  - CTA principal: `Ajustar valores do combinado` → `/configuracoes`
- **Subcaso C — Livre negativo para um na montagem (R6):**
  - Título: `Na divisão atual, o livre de Beto fica negativo`
  - Texto: `Com a divisão Meio a meio, Beto começaria o mês em −R$ 500,00. Experimente Proporcional à renda ou Mesma sobra.`
  - CTA principal: `Trocar forma de divisão` → `/configuracoes`

### Estado 3 — Carregando
**Quando ocorre:** abertura inicial da tela ou troca de mês.
- **Visual:** skeleton fiel à geometria exata da tela final (evita salto de layout / CLS):
  - Retângulo do seletor de mês (`h-11 w-48 rounded-full`).
  - Grid de 2 cards de Livre (`h-36 rounded-2xl` cada), mantendo empilhado no mobile e 2 colunas em `md:`.
  - Card do Combinado com 3 linhas de skeleton (`h-16` cada).
  - 3 linhas de skeleton nos últimos lançamentos.
- **Acessibilidade:** container com `aria-busy="true"` e `<span className="sr-only">Carregando o combinado do mês...</span>`.
- **Sem bloqueio desnecessário:** o `LoadingOverlay` de tela cheia fica restrito apenas ao onboarding inicial de criação de espaço, não ao carregamento normal da home.

### Estado 4 — Erro
**Quando ocorre:** falha de rede ou erro ao buscar plano/lançamentos no Supabase.
- **Regra:** mantém o cabeçalho e a navegação funcionando; mensagem calma, sem código de erro técnico e sem culpa.
- **Ícone:** alerta em fundo suave (`bg-negative-bg text-negative`).
- **Título:** `Não conseguimos carregar o combinado deste mês`
- **Texto:** `Confira sua conexão e tente de novo. Nenhum dado foi perdido.`
- **CTA principal (`min-h-11`):** `Tentar de novo` (com estado `Tentando de novo...` enquanto recarrega).

### Estado 5 — Livre negativo (R13 + R17 + R21)
**Quando ocorre:** o `Livre agora` de uma (ou das duas) pessoas fica menor que `R$ 0,00`.
- **Regra visual e de tom:**
  - O card da pessoa negativa ganha borda de 1,5px em `border-negative/50`, faixa/selo superior em `bg-negative-bg text-negative` com ícone de alerta + rótulo **`Acima do livre`** (nunca só cor).
  - O valor mostra o sinal de menos explícito em cor `text-negative`: **`−R$ 180,00`**.
  - **Zero julgamento ou bronca** ("você gastou demais" é proibido). Apenas fato e consequência prevista na R17:
    - Sublinha: `Passou R$ 180,00 do livre de dezembro`
    - Nota da regra (mês normal — R17): `Se fechar assim, esse valor sai do seu livre em janeiro.`
    - Nota da regra (se for o primeiro mês de adaptação — R21): `Primeiro mês de adaptação: esse excesso não passa para janeiro.`
  - Link: `Ver de onde veio` (abre o Drawer destacando o que puxou para baixo: excesso anterior, estouros do casal e/ou gastos pessoais).
  - O card do parceiro que está positivo continua neutro/positivo normalmente, sem comparações entre os dois.

### Estado 6 — Estouro do Dia a dia (R14 + R5)
**Quando ocorre:** gastos do Dia a dia passam do valor combinado no mês (ex.: `R$ 1.700,00` gastos de `R$ 1.500,00` combinados → estouro de `R$ 200,00`).
- **Efeito na linha "Dia a dia" (bloco Combinado do casal):**
  - Borda lateral/destaque suave em `bg-warning-bg border-warning/40`.
  - Selo com ícone + texto: **`Passou R$ 200,00`**.
  - Barra de progresso em 100% na cor `bg-warning`.
  - Texto factual explicando a divisão (R5/R14): `R$ 1.700,00 usados de R$ 1.500,00 · Já descontado do livre: −R$ 120,00 de Ana e −R$ 80,00 de Beto.`
- **Efeito imediato nos 2 cards de Livre no topo:**
  - Os valores principais de Ana e Beto já exibem o livre **com o estouro descontado** (R13).
  - Cada card exibe uma linha curta factual logo abaixo da referência: `Inclui −R$ 120,00 do estouro do Dia a dia` (no de Ana) e `Inclui −R$ 80,00 do estouro do Dia a dia` (no de Beto).
- **Independência entre partes (R14):** mesmo que Contas fixas esteja abaixo do previsto, a linha de Contas fixas permanece separada e nunca mostra "compensado". Se Contas fixas também estourar, exibe seu próprio selo `Passou R$ X` e sua própria linha no `"De onde veio"`.

---

## 5. Esboços (Mobile-first e adaptação para Tablet / Desktop)

### A. Mobile (`< 768px`, referência 375px — coluna única)
Os dois cards de Livre ficam **empilhados** no mobile para que valores longos (ex.: `−R$ 12.450,00`) tenham respiro total sem quebrar linha, cabendo ambos acima da dobra:

```text
+------------------------------------------+
| CoupleDin          [Avatar A][Avatar B]  |  <- h-14 (56px)
+------------------------------------------+
|     <     Dezembro 2026     >            |  <- alvos 44x44px
|  [!] 2 itens para revisar            >   |  <- só aparece se > 0
+------------------------------------------+
| LIVRE NESTE MÊS                          |
| +--------------------------------------+ |
| | (A) Livre de Ana              [Você] | |
| |                                      | |
| | R$ 1.240,00                          | |  <- 32px bold tabular-nums
| | de R$ 2.400,00 combinados            | |
| | Inclui −R$ 120,00 do Dia a dia       | |  <- só aparece se houver
| |                                      | |
| | [ Ver de onde veio               > ] | |  <- min-h-11 (44px)
| +--------------------------------------+ |
|                                          |
| +--------------------------------------+ |
| | (B) Livre de Beto     [Acima do livre]| | <- exemplo Estado 5
| |                                      | |
| | −R$ 180,00                           | |  <- sinal explícito + cor AA
| | Passou R$ 180,00 do livre do mês     | |
| | Se fechar assim, sai do livre em jan.| |
| |                                      | |
| | [ Ver de onde veio               > ] | |
| +--------------------------------------+ |
|                                          |
| +--------------------------------------+ |  <- R9 (só se > R$ 0)
| | [Cartão] R$ 420,00 já usados de jan. | |
| | Vencem na próxima fatura. Ver    >   | |
| +--------------------------------------+ |
|                                          |
| COMBINADO DO CASAL     Ajustar combinado |
| +--------------------------------------+ |
| | Dia a dia           [!] Passou R$ 200| |  <- Estado 6 (independente)
| | [=========================100%======]| |
| | R$ 1.700 de R$ 1.500 · −120 Ana −80 B| |
| |--------------------------------------| |
| | Contas fixas         R$ 3.500 prev.  | |
| | [===================82%====         ]| |
| | R$ 2.900 pagos até agora          >  | |
| |--------------------------------------| |
| | Futuro               R$ 1.000 comb.  | |
| | [=============60%===                ]| |
| | R$ 600 já aportados neste mês     >  | |
| +--------------------------------------+ |
|                                          |
| ÚLTIMOS LANÇAMENTOS            Ver todos |
| +--------------------------------------+ |
| | Mercado Central     −R$ 245,00       | |
| | 24 dez · [Dia a dia]                 | |
| |--------------------------------------| |
| | Academia            −R$ 149,00       | |
| | 22 dez · [Livre · Ana]               | |
| |--------------------------------------| |
| | Aporte Apartamento   R$ 600,00       | |
| | 15 dez · [Futuro]                    | |
| +--------------------------------------+ |
|                                          |
|          [ + Registrar gasto ]           |  <- botão flutuante/sticky
+------------------------------------------+
| Início | Lançamentos | Futuro | Combin.  |  <- bottom nav (4 itens)
+------------------------------------------+
```

### B. Tablet (`md: 768px`) e Desktop (`lg: 1024px+`, container `max-w-5xl`)
- **Tablet (`md:`):** os 2 cards de Livre passam imediatamente para **`grid-cols-2`** lado a lado com mesma altura; faixa R9 ocupa largura total; Combinado e Últimos lançamentos seguem em coluna única confortável.
- **Desktop (`lg:`):** sidebar esquerda enxuta; topo com seletor de mês à esquerda e botão primário `+ Registrar gasto` à direita; os 2 cards de Livre em `grid-cols-2`; faixa R9 em largura total; abaixo, grid `lg:grid-cols-12` com **7 colunas** para o Combinado do casal e **5 colunas** para Últimos lançamentos.

```text
+---------------+-------------------------------------------------------------+
| CoupleDin     |  < Dezembro 2026 >      [!] 2 para revisar   [+ Registrar]  |
|               +-------------------------------------------------------------+
| * Início      |  LIVRE NESTE MÊS                                            |
|   Lançamentos |  +--------------------------+  +--------------------------+ |
|   Futuro      |  | (A) Livre de Ana  [Você] |  | (B) Livre de Beto        | |
|   Combinado   |  |                          |  |                          | |
| ------------- |  | R$ 1.240,00              |  | R$ 860,00                | |
|   Revisar [2] |  | de R$ 2.400,00 combinados|  | de R$ 1.600,00 combinados| |
|   Cartões     |  |                          |  |                          | |
|   Relatórios  |  | Ver de onde veio       > |  | Ver de onde veio       > | |
|               |  +--------------------------+  +--------------------------+ |
|               |                                                             |
|               |  +--------------------------------------------------------+ |
|               |  | [Cartão] R$ 420,00 já usados de janeiro · Vencem na    | |
|               |  | próxima fatura e não reduzem o livre de hoje.   Ver >  | |
|               |  +--------------------------------------------------------+ |
|               |                                                             |
|               |  +-------------------------------+  +---------------------+ |
|               |  | COMBINADO DO CASAL   Ajustar  |  | ÚLTIMOS LANÇAMENTOS | |
|               |  |                               |  |            Ver todos| |
|               |  | Dia a dia       Restam R$ 420 |  | Mercado     −R$ 245 | |
|               |  | [================72%===     ] |  | 24 dez · Dia a dia  | |
|               |  | R$ 1.080 de R$ 1.500        > |  |---------------------| |
|               |  |-------------------------------|  | Academia    −R$ 149 | |
|               |  | Contas fixas    R$ 3.500 prev |  | 22 dez · Livre·Ana  | |
|               |  | [==================82%==    ] |  |---------------------| |
|               |  | R$ 2.900 pagos até agora    > |  | Aporte Meta  R$ 600 | |
|               |  |-------------------------------|  | 15 dez · Futuro     | |
|               |  | Futuro          R$ 1.000 comb |  |---------------------| |
|               |  | [=============60%===        ] |  | Farmácia     −R$ 84 | |
|               |  | R$ 600 já aportados         > |  | 14 dez · Dia a dia  | |
|               |  +-------------------------------+  +---------------------+ |
+---------------+-------------------------------------------------------------+
```

### C. Painel "De onde veio" (Drawer no mobile / Sheet à direita no desktop)
```text
+----------------------------------------+
| De onde veio o livre de Ana        [X] |
| Dezembro 2026 · Mesmos valores p/ os 2 |
+----------------------------------------+
| Livre combinado no plano    R$ 2.400,00|
| Estouro do Dia a dia (60%)   −R$ 120,00|
| Gastos pessoais do mês     −R$ 1.040,00|
|   Inclui parcelas/assinaturas do dia 1 |
| -------------------------------------- |
| Livre agora                 R$ 1.240,00|
+----------------------------------------+
| GASTOS PESSOAIS EM DEZEMBRO            |
| Academia                       −R$ 149 |
| 22 dez                                 |
| -------------------------------------- |
| Tênis (parcela 2/4)            −R$ 150 |
| 01 dez · Descontado no dia 1           |
| -------------------------------------- |
| Almoço com amigos               −R$ 95 |
| 18 dez · Pago por Beto (entra acerto)  |
+----------------------------------------+
```

---

## 6. Design System — Tokens prontos para Tailwind v4 (`src/styles.css`)

### Diagnóstico de acessibilidade na paleta atual (`src/styles.css`)
Na checagem WCAG 2.1 AA (mínimo **4,5:1** para texto normal):
- `--muted-foreground` atual (`#4E7CB2` sobre `#FFFFFF`) entrega **4,33:1** → **abaixo de AA** (e ainda menor sobre `#EFE8E0`).
- `--destructive` atual (`#FFFFFF` sobre `#E84797`) entrega **3,63:1** → **abaixo de AA**.
- A tela atual usa `text-[10px]` em vários rótulos e cartões com gradientes fortes (`.card-gradient-blue`, `.card-gradient-magenta`), o que cansa a leitura e remete a dashboard bancário.

A proposta preserva a identidade da marca (**azul cobalto `#203F9A`** + **neutro quente areia `#EFE8E0`**), migra superfícies dos cards principais para fundo limpo com hierarquia tipográfica, adota `oklch` (como já pede o comentário de `src/styles.css`) e garante contraste **acima de 5,3:1** em todos os pares de texto.

### 6.1 Cores semânticas (`@theme inline` + `:root` / `.dark`)

| Token CSS | Classe Tailwind | Light (`oklch` / HEX) | Dark (`oklch` / HEX) | Contraste AA | Uso |
|---|---|---|---|---|---|
| `--background` | `bg-background` | `oklch(0.980 0.005 78.3)` `#FAF8F5` | `oklch(0.192 0.004 286.0)` `#141416` | — | Fundo da página (off-white quente) |
| `--card` | `bg-card` | `oklch(1.000 0.000 0)` `#FFFFFF` | `oklch(0.228 0.008 285.8)` `#1C1C20` | — | Superfície dos cards |
| `--muted` | `bg-muted` | `oklch(0.934 0.013 71.3)` `#EFE8E0` | `oklch(0.271 0.011 285.6)` `#26262C` | — | Fundos secundários e trilhos de barra |
| `--border` | `border-border` | `oklch(0.889 0.018 73.1)` `#E2D9CE` | `oklch(0.320 0.014 285.6)` `#32323A` | — | Bordas sutis e divisores |
| `--foreground` | `text-foreground` | `oklch(0.200 0.000 0)` `#161616` | `oklch(0.970 0.001 106.4)` `#F5F5F4` | 18,1:1 / 15,6:1 | Texto principal e valores |
| `--muted-foreground` | `text-muted-foreground` | `oklch(0.460 0.024 267.0)` `#525866` | `oklch(0.756 0.023 263.2)` `#A8B0BF` | 7,1:1 / 7,8:1 | Subtítulos, datas, rótulos |
| `--primary` | `bg-primary` / `text-primary` | `oklch(0.404 0.153 265.5)` `#203F9A` | `oklch(0.768 0.118 265.1)` `#8FB2FF` | 9,4:1 / 8,1:1 | CTA principal, links, foco |
| `--primary-foreground` | `text-primary-foreground` | `oklch(1.000 0.000 0)` `#FFFFFF` | `oklch(0.210 0.034 263.4)` `#101828` | 9,4:1 / 8,4:1 | Texto sobre `bg-primary` |
| `--free-positive` | `text-free-positive` | `oklch(0.470 0.093 165.5)` `#0F6B4E` | `oklch(0.777 0.131 167.1)` `#4FD1A5` | 6,5:1 / 8,9:1 | Livre positivo, meta concluída |
| `--free-positive-bg` | `bg-free-positive-bg` | `oklch(0.959 0.015 171.1)` `#E8F5F0` | `oklch(0.264 0.032 172.0)` `#132A23` | 5,8:1 / 10,0:1 | Fundo de selo positivo |
| `--warning` | `text-warning` / `bg-warning` | `oklch(0.515 0.123 58.2)` `#9A5200` | `oklch(0.804 0.146 75.3)` `#F5B041` | 5,9:1 / 9,0:1 | Estouro Dia a dia/Fixas, aviso R9 |
| `--warning-bg` | `bg-warning-bg` | `oklch(0.971 0.021 76.5)` `#FEF4E6` | `oklch(0.262 0.033 73.6)` `#2E2212` | 5,4:1 / 9,7:1 | Fundo de faixa de atenção |
| `--negative` | `text-negative` / `bg-negative` | `oklch(0.508 0.180 11.3)` `#B4234B` | `oklch(0.723 0.171 7.0)` `#FB7193` | 6,4:1 / 6,4:1 | Livre negativo e erro (substitui `#E84797`) |
| `--negative-bg` | `bg-negative-bg` | `oklch(0.957 0.019 5.3)` `#FDECEF` | `oklch(0.241 0.044 356.5)` `#301620` | 5,6:1 / 8,9:1 | Fundo de alerta/erro |
| `--partner-a` / `-bg` | `text-partner-a` / `bg-partner-a-bg` | `#203F9A` / `#EDF1FA` | `#8FB2FF` / `#1A243B` | 8,3:1 | Avatar/tag do Parceiro A (neutro) |
| `--partner-b` / `-bg` | `text-partner-b` / `bg-partner-b-bg` | `#6B3478` / `#F6EEF8` | `#D89EE8` / `#2B1B33` | 7,8:1 | Avatar/tag do Parceiro B (neutro) |

Mapeamento direto no `@theme inline` de `src/styles.css`:
```css
--color-free-positive: var(--free-positive);
--color-free-positive-bg: var(--free-positive-bg);
--color-warning: var(--warning);
--color-warning-bg: var(--warning-bg);
--color-negative: var(--negative);
--color-negative-bg: var(--negative-bg);
--color-partner-a: var(--partner-a);
--color-partner-a-bg: var(--partner-a-bg);
--color-partner-b: var(--partner-b);
--color-partner-b-bg: var(--partner-b-bg);
```

### 6.2 Tipografia (Tailwind + números tabulares)
- **Família:** `font-sans` (pilha limpa sem serifa; opcional carregar `Plus Jakarta Sans` ou `Inter` sem custo externo pesado, ou manter system UI sans já nativa e rápida).
- **Regra obrigatória:** todo valor monetário usa `tabular-nums` (`font-variant-numeric: tabular-nums`) e **nenhum texto fica menor que `12px` (`text-xs`)** — eliminar os `text-[10px]` existentes.

| Papel | Classes Tailwind | Tamanho / Peso |
|---|---|---|
| **Número principal (Livre)** | `text-3xl sm:text-4xl font-bold tracking-tight leading-none tabular-nums` | 30px / 36px · 700 |
| **Título de tela / estado vazio** | `text-xl sm:text-2xl font-bold tracking-tight leading-snug` | 20px / 24px · 700 |
| **Título de seção** | `text-xs font-semibold uppercase tracking-wider text-muted-foreground` | 12px · 600 |
| **Título de card / linha** | `text-base font-semibold leading-snug text-foreground` | 16px · 600 |
| **Valor secundário (partes / lista)** | `text-sm sm:text-base font-semibold tabular-nums` | 14px / 16px · 600 |
| **Texto corrido / explicação** | `text-sm font-normal leading-relaxed text-muted-foreground` | 14px · 400 |
| **Rótulo / data / selo** | `text-xs font-medium leading-normal` | 12px · 500 |

### 6.3 Espaçamentos, raios e acessibilidade
- **Container principal:** `max-w-5xl mx-auto px-4 py-5 md:px-8 md:py-8`
- **Ritmo vertical entre seções:** `space-y-6` (`24px`)
- **Grid dos cards de Livre:** `grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4` (`12px` mobile / `16px` desktop)
- **Grid inferior (desktop):** `grid grid-cols-1 lg:grid-cols-12 gap-6` (`lg:col-span-7` Combinado + `lg:col-span-5` Últimos lançamentos)
- **Padding interno dos cards:** `p-4 sm:p-5` (`16px` / `20px`)
- **Raios de borda:** cards `rounded-2xl` (`1rem`), botões/inputs `rounded-xl` (`0.75rem`), selos/chips `rounded-full`
- **Alvos de toque (obrigatório):** `min-h-11 min-w-11` (`44×44px`) em setas do mês, botões `"Ver de onde veio"`, linhas clicáveis das partes do combinado, botão `+ Registrar gasto` (`h-12`, 48px) e itens da barra inferior.
- **Foco de teclado:** `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background`
- **Sem depender só de cor:** todo estado (`Acima do livre`, `Passou R$ X`, `Já usados de janeiro`) combina **cor AA + ícone + texto explícito + sinal `−`**.

### 6.4 Componentes sugeridos para o Tech Lead
1. `MonthSelector` — seletor `< Mês Ano >` com alvos de 44px.
2. `PartnerFreeCard` — card do Livre de cada parceiro (suporta variantes `positive`, `negative`, `first-month-adaptation` e linha factual de desconto por estouro/mês anterior).
3. `ExplainNumberDrawer` — usa `Drawer` (mobile) e `Sheet` (desktop), ambos já presentes em `src/components/ui/`, exibindo fórmula + lançamentos de qualquer número.
4. `NextMonthUsageStrip` — faixa condicional da R9 (`"R$ X já usados de [mês]"`).
5. `PlanPartsSummaryCard` — bloco com 3 linhas independentes (`Dia a dia`, `Contas fixas`, `Futuro`).
6. `RecentActivityList` — lista de 3 a 5 lançamentos com etiqueta da parte (sem ênfase em orçamento por categoria).
7. `HomeStateCard` — componente único para os estados `empty-no-plan`, `incomplete-plan` (subcasos A/B/C) e `error`.

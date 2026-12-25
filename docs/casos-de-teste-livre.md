# Casos de teste do cálculo do livre (seção 8 de `docs/regras-do-combinado.md`)

**Autor:** Especialista financeiro · **Data:** 25/12/2026 · **Fonte:** branch `claude/focused-hawking-nviota`, documento "aprovado · 25/12/2026".
**Status:** proposta para o Tech lead. Nada aqui muda as regras; os pontos marcados **[AMBÍGUO]** precisam do fundador.

Todos os valores estão em **centavos inteiros** (R22). `A` = Ana, `B` = Beto. Salvo indicação, **Ana criou o espaço** (importa só para arredondamento, R22).
Os números foram conferidos com uma calculadora de referência (`calc_ref.py`, nesta mesma pasta). Ela não é código do app, só um "gabarito".

## 0. Fórmulas usadas (como li as regras)

```text
contribuição      = parte do plano de cada um (R4); livre do plano = renda − contribuição
estouro_cf        = max(0, CF_real − CF_plano)      sobra_cf = max(0, CF_plano − CF_real)
estouro_dd        = max(0, DD_real − DD_plano)      sobra_dd = max(0, DD_plano − DD_real)
parte no estouro  = divisão de cada estouro pela R5 (Contas fixas e Dia a dia em separado, R14)
livre_final       = livre do plano − excesso trazido − parte nos estouros − gastos pessoais (por DONO)
sobra_livre       = max(0, livre_final)
excesso_próx_mês  = max(0, −livre_final)            (zero no primeiro mês, R21)
cabe              = contribuição + parte nos estouros + gastos pessoais + sobra_livre
já_saiu           = tudo que pagou (conjunto + pessoal de qualquer dono) + aportes + transf. enviadas − recebidas
falta             = cabe − já_saiu
futuro_a_receber  = falta_A + falta_B
```

Repare: o "excesso trazido" reduz o livre, mas **não** entra em "cabe". É assim que a pessoa "fica" com o valor para repor (R17). Confere com o E3.

**Base de todos os casos E1 a E5:** rendas A 600000 · B 400000 · proporcional (60/40) · CF 350000 · DD 150000 · Futuro 100000.
Plano: contribuição A 360000 · B 240000 · livre do plano A 240000 · B 160000.

## 1. Casos E1 a E7

Em todos: cada pessoa pagou os próprios gastos pessoais, ninguém fez aporte nem transferência durante o mês, sem excesso trazido. Exceções estão escritas no caso.

### E1. Mês com sobra (confere com o documento)

| Entrada | A | B |
|---|---|---|
| CF real / DD real | 350000 / 140000 | |
| Gastos pessoais (dono = pagador) | 225000 | 130000 |
| Gastos conjuntos pagos | 340000 | 150000 |

| Saída esperada | A | B |
|---|---|---|
| Estouros / sobras das partes | sobra_dd 10000, sem estouro | |
| Livre inicial → final | 240000 → 15000 | 160000 → 30000 |
| Sobra do livre | 15000 | 30000 |
| Cabe | 600000 | 400000 |
| Já saiu | 565000 | 280000 |
| Falta | **35000** | **120000** |
| Livre do mês seguinte | 240000 | 160000 |

Futuro recebe **155000** = 100000 plano + 10000 Dia a dia + 15000 + 30000.
Transferências: A → Futuro 35000; B → Futuro 120000.

### E2. Uma pessoa pagou quase tudo (confere)

Igual ao E1, mas conjuntos pagos: A 430000 · B 60000.

| Saída | A | B |
|---|---|---|
| Livre final / sobra | 15000 | 30000 |
| Cabe | 600000 | 400000 |
| Já saiu | 655000 | 190000 |
| Falta | **−55000** | **210000** |

Futuro recebe 155000. Transferências: **B → A 55000; B → Futuro 155000**. Os livres são idênticos ao E1 (quem pagou não muda o livre, R8).

### E3. Estouro do Dia a dia e excesso pessoal (confere)

| Entrada | A | B |
|---|---|---|
| CF real / DD real | 350000 / 170000 | |
| Gastos pessoais | 225000 | 170000 |
| Conjuntos pagos | 340000 | 180000 |

| Saída | A | B |
|---|---|---|
| Estouro DD 20000 → parte | 12000 | 8000 |
| Livre final | 3000 | **−18000** |
| Sobra do livre | 3000 | 0 |
| Excesso para o mês seguinte | 0 | 18000 |
| Cabe | 600000 | 418000 |
| Já saiu | 565000 | 350000 |
| Falta | **35000** | **68000** |
| Livre do mês seguinte | 240000 | **142000** |

Futuro recebe **103000** = 100000 + 3000. Transferências: A → Futuro 35000; B → Futuro 68000.
Atenção: Beto deve 68000, mas só sobraram 50000 da renda dele. Ele precisa de outro dinheiro ou deixa **pendência de 18000** (R18). Ver caso B-PEND.

**E3b. Mês seguinte do Beto (novo):** tudo no plano; B gasta 142000 pessoais, paga 240000 de conjuntos; A gasta 240000, paga 260000 de conjuntos.
Saída: livre final A 0 · B 0; cabe A 600000 · B 382000; falta A 100000 · B **0**; Beto fica com **18000** da renda (repõe o excesso). Futuro 100000.

**E3c. Mesmo E3 no primeiro mês (R21):** mesmos livres finais e faltas, mas excesso do Beto para o mês seguinte = **0** (livre seguinte 160000) e as transferências só são geradas se os dois quiserem (padrão: não gerar).

### E4. Conta fixa mais cara (confere; faltavam os pagadores)

| Entrada | A | B |
|---|---|---|
| CF real / DD real | 360000 / 150000 | |
| Gastos pessoais | 200000 | 150000 |
| Conjuntos pagos **[suposição minha]** | 360000 (CF) | 150000 (DD) |

| Saída | A | B |
|---|---|---|
| Estouro CF 10000 → parte | 6000 | 4000 |
| Livre final / sobra | 34000 | 6000 |
| Cabe | 600000 | 400000 |
| Já saiu | 560000 | 300000 |
| Falta | 40000 | 100000 |

Futuro recebe **140000** (confere com o documento).

### E5. Um pagou algo do outro (confere; faltavam dados)

Suposições para fechar: o gasto pessoal total de Beto é 160000 **incluindo** os 20000 que Ana pagou; Ana fez o aporte de 100000; conjuntos pagos A 260000 · B 240000.

| Entrada | A | B |
|---|---|---|
| Gastos pessoais por dono | 240000 | 160000 |
| Gastos pessoais por pagador | 260000 (240000 seus + 20000 de B) | 140000 |
| Aporte feito | 100000 | 0 |

| Saída | A | B |
|---|---|---|
| Livre final | 0 | 0 |
| Cabe | 600000 | 400000 |
| Já saiu | 620000 | 380000 |
| Falta | −20000 | 20000 |

Futuro a receber: **0**. Transferências: **B → A 20000**.

**E5-alt (outra leitura):** Beto já tinha gastado 160000 sozinho, e os 20000 são a mais. Então livre final B = −20000, excesso de 20000 no mês seguinte (livre 140000), cabe B 420000, já saiu 400000, falta 20000. A transferência é a mesma (B → A 20000), mas muda o mês seguinte. Ver ambiguidade 2.

### E6. Mesma sobra com estouro do Dia a dia (confere; completei o fechamento)

Rendas A 600000 · B 400000 · **Mesma sobra** · CF 350000 · DD 150000 · Futuro 100000.
Plano: contribuição A 400000 · B 200000 · livre do plano 200000 cada.

| Entrada | A | B |
|---|---|---|
| CF real / DD real | 350000 / 170000 | |
| Gastos pessoais **[suposição]** | 150000 | 180000 |
| Conjuntos pagos **[suposição]** | 350000 | 170000 |

| Saída | A | B |
|---|---|---|
| Estouro DD 20000 → parte (metade, R5) | 10000 | 10000 |
| Livre logo após o estouro (o que o documento testa) | **190000** | **190000** |
| Livre final / sobra | 40000 | 10000 |
| Cabe | 600000 | 400000 |
| Já saiu | 500000 | 350000 |
| Falta | 100000 | 50000 |

Futuro recebe 150000.

### E7. Cartão (confere; função "mês da fatura")

Cartão com fechamento dia 25 e vencimento dia 05.

| Compra em | Fatura fecha | Vence | Pesa em |
|---|---|---|---|
| 24/11/2026 | 25/11 | 05/12 | dezembro/2026 |
| 30/11/2026 | 25/12 | 05/01 | janeiro/2027 |
| **10/12/2026** | 25/12 | 05/01 | **janeiro/2027** |
| 24/12/2026 | 25/12 | 05/01 | janeiro/2027 |
| **25/12/2026** (dia do fechamento) | 25/01 | 05/02 | **fevereiro/2027** |
| 26/12/2026 | 25/01 | 05/02 | fevereiro/2027 |

Cartão com fechamento dia 05 e vencimento dia 15 (vence no mesmo mês): compra 03/12 → dezembro; compra 05/12 → janeiro.

Testes de efeito, com Ana comprando 30000 pessoal em 10/12/2026 no cartão (fecha 25, vence 05):
- Livre de Ana em **dezembro** não muda (240000). Dezembro mostra "30000 já usados de janeiro".
- Livre de Ana em **janeiro** cai 30000. Em janeiro, os 30000 entram em "já saiu" dela (R18).
- Lançar o pagamento da fatura em 05/01/2027 não muda nenhum livre, nenhum "cabe" e nenhuma falta (R10).
- Parcelado: 100000 em 3x a partir dessa compra → jan 33334, fev 33333, mar 33333.

## 2. Casos de borda que faltavam

### R6. Limites do plano

| ID | Entrada | Saída esperada |
|---|---|---|
| B-R6-1 | rendas 600000/400000, partes 350000+150000+500001 | não ativa; "faltam 1" (R$ 0,01) |
| B-R6-2 | mesmas rendas, partes somando exatamente 1000000, proporcional | **ativa**; livre 0 e 0 ("passam da renda" = estritamente maior) |
| B-R6-3 | rendas 600000/250000, partes 600000, meio a meio | não ativa; livre B = −50000; sugere outra forma |
| B-R6-4 | mesmo, proporcional | ativa; contrib A 423529 · B 176471; livre A 176471 · B 73529 |
| B-R6-5 | mesmo, mesma sobra | ativa; contrib A 475000 · B 125000; livre 125000 cada |
| B-R6-6 | rendas 600000/300000, partes 600000, meio a meio | **ativa**; livre B = 0 (zero não é negativo) |
| B-R6-7 | rendas 600000/0, partes 500000, proporcional | ativa com sugestão de "Mesma sobra"; contrib A 500000 · B 0; livre A 100000 · B 0 |
| B-R6-8 | mesmo, mesma sobra | ativa; contrib A 550000 · **B −50000** (recebe); livre 50000 cada |
| B-R6-9 | mesmo, meio a meio | não ativa; livre B −250000 |
| B-R6-10 | rendas 0/0 | sem plano; o cálculo não divide por zero |

**B-R6-11. Acerto com contribuição negativa:** plano do B-R6-8 (CF 300000, DD 100000, Futuro 100000). A pagou todos os conjuntos (400000) e o aporte (100000). Gastos pessoais A 50000 · B 50000 (cada um pagou o seu).
Saída: cabe A 600000 · B 0; já saiu A 550000 · B 50000; falta A 50000 · B −50000; Futuro a receber 0; transferência **A → B 50000**.

### R22. Centavos, 60/40 e parcelas

Arredondamento usado: para o inteiro mais próximo; empate (,5) para cima, a favor da parte do criador. Ver ambiguidade 6.

| ID | Entrada | Saída esperada |
|---|---|---|
| B-R22-1 | dividir 10001 em 60/40, criador A | A 6001 · B 4000 (exemplo do documento) |
| B-R22-2 | o mesmo, criador B | A 6001 · B 4000 (igual: fora do empate, o criador não muda nada) |
| B-R22-3 | dividir 10002 em 60/40 | A 6001 · B 4001 (distingue "mais próximo" de "sempre para cima", que daria 6002) |
| B-R22-4 | dividir 1 em 60/40 | A 1 · B 0 |
| B-R22-5 | dividir 10001 meio a meio, criador A | A 5001 · B 5000 |
| B-R22-6 | o mesmo, criador B | A 5000 · B 5001 (aqui o criador decide) |
| B-R22-7 | rendas 500000/250000 (2/3), dividir 10000 | A 6667 · B 3333 (proporção exata das rendas, sem arredondar a porcentagem) |
| B-R22-8 | rendas 500000/250000, partes 400001, proporcional | contrib A 266667 · B 133334; livre A 233333 · B 116666; soma das contribuições = 400001 |
| B-R22-9 | parcelas: 100000 em 3x | 33334 · 33333 · 33333 (documento) |
| B-R22-10 | parcelas: 10000 em 6x | **1670** · 1666 · 1666 · 1666 · 1666 · 1666 (as outras arredondam para baixo, a primeira leva a diferença) |
| B-R22-11 | parcelas: 100 em 3x | 34 · 33 · 33 |
| B-R22-12 | parcelas: 300000 em 10x | 10 × 30000; com 60/40, A 18000 · B 12000 por mês (exemplo do sofá, R16) |
| B-R22-13 | parcela conjunta 33334 em 60/40 | A 20000 · B 13334 (primeiro divide em parcelas, depois cada parcela pela R5) |
| B-R22-14 | fatura traz 33335 na 1ª parcela em vez de 33334 | vale 33335 naquele mês; as demais seguem 33333 (suposição: a regra não diz se as outras se ajustam) |
| B-R22-15 | Mesma sobra, rendas 600000/400000, partes 599999, criador A | contrib A 400000 · B 199999; livre A 200000 · B 200001 (**proposta**, ver ambiguidade 8) |
| B-R22-16 | o mesmo, criador B | contrib A 399999 · B 200000; livre A 200001 · B 200000 |
| Propriedade | qualquer divisão | soma das partes = valor original, sempre |

### "Mesma sobra" com estouro nas Contas fixas

Plano do E6 (contrib A 400000 · B 200000 · livre 200000 cada).

| ID | Entrada | Saída esperada |
|---|---|---|
| B-MS-1 | CF real 360000, DD 150000; pessoais A 150000 · B 180000; conjuntos pagos A 360000 · B 150000 | estouro CF 10000 → 5000 cada; livre após estouro 195000 cada; livre final A 45000 · B 15000; cabe A 600000 · B 400000; já saiu A 510000 · B 330000; falta A 90000 · B 70000; Futuro 160000 |
| B-MS-2 | CF real 350001 (estouro de 1 centavo), sem gastos pessoais, criador A | parte A 1 · B 0; livre após estouro A 199999 · B 200000 (os livres deixam de ser iguais por 1 centavo, ver ambiguidade 9) |
| B-MS-3 | o mesmo, criador B | parte A 0 · B 1 |
| B-MS-4 | CF real 360000 **e** DD real 140000; pessoais A 150000 · B 180000; conjuntos pagos A 360000 · B 140000 | a sobra do DD **não** cobre o estouro do CF (R14): parte 5000 cada; livre final A 45000 · B 15000; falta A 90000 · B 80000; Futuro 170000 = 100000 + 10000 DD + 45000 + 15000 |
| B-PROP-4 | o mesmo do B-MS-4, mas proporcional (plano base) e pessoais A 200000 · B 150000 | parte 6000/4000; livre final A 34000 · B 6000; falta A 40000 · B 110000; Futuro 150000 |

### Outros que achei necessários

| ID | Entrada | Saída esperada |
|---|---|---|
| B-PEND | E3; Beto paga só 50000 dos 68000 | pendência de 18000 soma à falta do Beto no acerto seguinte |
| B-EXC-2 | livre do plano B 160000; excesso trazido 200000; gasta 10000 no mês | livre agora −40000 no dia 1, livre final −50000; excesso que segue 50000 (R17: continua nos próximos) |
| B-ESTORNO | E1 + estorno de 5000 de um gasto pessoal de A no mesmo mês | gasto pessoal A 220000; livre final 20000; não aparece como renda (R11) |
| B-FUT-1 | gasto de 50000 pago com a meta "viagem", adiantado por A | Dia a dia e livres não mudam; meta cai 50000; reembolso de 50000 para A fora do acerto (R12) |
| B-FUT-2 | rendimento de 3000 nos investimentos | nenhum livre, cabe ou falta muda (R12) |
| B-PAGADOR | E1 trocando o pagador de qualquer gasto | livres, sobras e soma das faltas iguais; só as faltas individuais mudam (R8) |

## 3. As 4 verificações gerais como propriedades testáveis

Para qualquer plano ativo e qualquer conjunto de lançamentos do mês (bom para teste com dados aleatórios):

1. **Contribuições fecham o plano:** `contrib_A + contrib_B == CF_plano + DD_plano + Futuro_plano`, inclusive com arredondamento e com contribuição negativa.
2. **Faltas = o que falta para o Futuro:** `falta_A + falta_B == Futuro_plano − aportes_feitos + sobra_cf + sobra_dd + sobra_livre_A + sobra_livre_B`. (Isso vale sempre pelas fórmulas; é a forma calculável de "valor que ainda deve ir para o Futuro".)
3. **Falta = renda que restou:** para a pessoa P com `livre_final_P ≥ 0`, `excesso_trazido_P == 0`, sem pendência anterior, sem renda extra fora do plano e com todas as compras de cartão no mês da fatura corrente: `falta_P == renda_plano_P − já_saiu_P`. Contraexemplo esperado: Beto no E3 (falta 68000, renda restante 50000) e no E3b (falta 0, renda restante 18000).
4. **Mesmos valores para os dois:** `calcular(entrada, visto_por=A) == calcular(entrada, visto_por=B)`, e o resultado não muda se a ordem dos lançamentos mudar (o cálculo é uma função pura de plano + lançamentos).

Propriedades extras ligadas às regras do meu papel:
- **Um só lugar:** soma dos gastos classificados (CF + DD + pessoais + Futuro) == soma dos lançamentos que são gasto; nenhum lançamento conta duas vezes.
- **Fatura neutra:** acrescentar o lançamento "pagamento da fatura" não muda nenhuma saída.
- **Pagador não muda o livre:** trocar o pagador de um gasto muda só "já saiu" e as faltas individuais; a soma das faltas fica igual.
- **Soma das faltas nunca negativa** quando os aportes estão bem classificados; se ficar negativa, o mês vai para "Revisar" (ver ambiguidade 12).

## 4. Conferência contra R1 a R22

Todos os números de E1 a E7 e dos exemplos das regras (R4, R6, R16, R22) **fecham**. Nenhum valor errado. Faltam dados em alguns exemplos e há regras ambíguas:

| # | Onde | Problema | Sugestão (precisa do fundador) |
|---|---|---|---|
| 1 | E4 | Não diz quem pagou os conjuntos nem as faltas | Acrescentar "A pagou 360000, B 150000; faltas 40000 e 100000" |
| 2 | E5 | Não diz se os 200 estão dentro dos 1.600 do Beto nem quem fez o aporte. As duas leituras dão a mesma transferência, mas mudam o livre do mês seguinte | Escrever "Beto gastou 1.600 no total, incluindo os 200" e "Ana fez o aporte" |
| 3 | E6 | Testa só o livre após o estouro | Acrescentar o fechamento (proposto acima) |
| 4 | E7 | Sem valores | Acrescentar um valor e o efeito em dezembro e janeiro (proposto acima) |
| 5 | E3 / R18 | Beto deve 680, mas só restaram 500 da renda. As regras fecham (pendência + excesso que fica com ele), mas o usuário vai estranhar | Mostrar no fechamento: "180 vêm do seu livre de janeiro" |
| 6 | R22 | Não diz o modo de arredondar ("mais próximo" ou "para cima") nem o empate | "Para o mais próximo; empate a favor do criador". O criador só importa no empate |
| 7 | R22 parcelas | "A diferença entra na primeira" admite duas contas (10000 em 6x: 1670 + 5×1666, ou 1665 + 5×1667) | "As demais parcelas arredondam para baixo; a primeira leva o resto" (bate com o exemplo) |
| 8 | R22 + Mesma sobra | Não diz se o arredondado é a contribuição ou o livre; com centavo ímpar dá resultados opostos | "O que se divide é o total das partes; o criador fica com a parte arredondada" |
| 9 | R5 + R22 | Na Mesma sobra, estouro ímpar deixa os livres diferentes em 1 centavo, contra "mantém os livres iguais" | Aceitar a diferença de 1 centavo e dizer isso na R5 |
| 10 | R5 / R14 | Não diz se o estouro se divide por lançamento, por parte ou somado | Dividir o total de cada parte no mês (CF e DD em separado) |
| 11 | R17 x R18 | A sobra do DD/CF vai para o Futuro "se os dois confirmarem", mas a fórmula do acerto já a manda sempre | Definir o destino quando não houver confirmação (ex.: volta aos dois na proporção da R5) |
| 12 | R12 x R18 | "Aporte acima do combinado" não diz se o limite é do casal ou de cada um, nem como entra no acerto | Limite do casal; quem lança marca "extra meu"; conta como gasto pessoal em "cabe" e como aporte em "já saiu" |
| 13 | R8 | Pago pela conta conjunta "conta como pago pelos dois", mas não diz como contar os depósitos nessa conta. Na Mesma sobra, dividir o pagamento 50/50 e as contribuições 4000/2000 distorce o acerto | Regra para depósito na conta conjunta (ex.: depósito = "já saiu" de quem depositou; pagamento pela conjunta não conta para ninguém) |
| 14 | R6 | O exemplo "−R$ 500" não diz o total das partes (supus 6.000); não diz se livre 0 ativa | Escrever "partes de R$ 6.000" e "livre zero ativa" |
| 15 | R6 | Pessoa sem renda + proporcional: "sugere" Mesma sobra, mas não diz se bloqueia | Ativa com sugestão (como usei no B-R6-7) |
| 16 | R14 x R2 | Parcelado conjunto fora do plano "entra na conta do plano" nos meses seguintes, mas o plano só muda com aceite dos dois | Dizer que isso é exceção à R2 ou que pede aceite |
| 17 | R21 | Começo no meio do mês: as partes são proporcionais aos dias ou cheias? | Valores cheios (é mês de adaptação) |
| 18 | R9 | Fechamento dia 29 a 31 em mês curto; vencimento em fim de semana; fuso da data | Dia inexistente = último dia do mês; usar o vencimento impresso na fatura; fuso de São Paulo |

## 5. Arquivos

- `casos-de-teste-livre.md`: este documento.
- `calc_ref.py`: calculadora de referência usada para conferir. Roda com `python -I calc_ref.py`.

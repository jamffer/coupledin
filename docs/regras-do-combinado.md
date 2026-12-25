# Regras do Combinado

**Situação:** aprovado · **Data:** 25/12/2026

Este documento define como o CoupleDin calcula o dinheiro do casal. O código, as telas e os testes seguem o que está aqui. Se uma regra mudar, muda primeiro neste arquivo.

**Origem de cada regra:** **[V]** decidida por você · **[P]** proposta que você já viu na conversa e não contestou · **[N]** nova, definida ao escrever este documento.

## 1. Para que serve

O casal deve abrir o app e saber **quanto cada um ainda pode gastar neste mês sem descumprir o que combinaram**.

**Objetivos**
- Um só número principal por pessoa: o **livre**.
- Cada gasto entra em um único lugar, uma única vez.
- Os dois parceiros veem sempre os mesmos valores.
- O fechamento termina em uma lista curta de transferências.

**Fora deste documento**
- Metas pessoais, vendas e proventos, simulação de renda, Open Finance.
- Saldo bancário: o app informa o livre do plano, não o saldo da conta.
- Regras para o fim do relacionamento, que ficarão no documento de segurança.

**O que seria um fracasso**
- Parecer uma planilha, com limites por categoria.
- Comentar, comparar ou julgar gastos pessoais.
- Mostrar um número sem conseguir explicar de onde ele veio.

## 2. As quatro partes

| Parte | O que é | Exemplo |
|---|---|---|
| **Contas fixas** | Compromissos do casal com valor esperado, inclusive parcelas conjuntas | Aluguel, luz, sofá em 10x |
| **Dia a dia** | Um valor mensal único para gastos variáveis do casal | Mercado, farmácia, restaurante a dois |
| **Futuro** | O que o casal separa para metas e investimentos | Entrada do apartamento |
| **Livre** | O que sobra para cada pessoa gastar como quiser | Academia, roupa, presente |

**R1. Conta principal [P]**

```text
Livre do casal = rendas − Contas fixas − Dia a dia − Futuro
```

**R2. Fato e plano são diferentes [N]**
- **Plano** é o que o casal combina: rendas, forma de divisão e valor de cada parte. Só muda com o aceite dos dois.
- **Fato** é o que aconteceu: uma compra, uma conta que veio mais cara. É registrado por qualquer um, sem aceite.

**R3. Todos os gastos são visíveis aos dois [V]**
- O convite avisa isso antes de o parceiro entrar. [P]
- Cada pessoa classifica e altera os próprios gastos pessoais. O parceiro só visualiza. [N]

## 3. Como dividir

O casal escolhe **uma** forma, que vale para todos os gastos conjuntos. **[N]** A escolha de divisão por gasto, que existe hoje, deixa de ser usada.

**R4. Formas de divisão [P]**

Exemplo: rendas de R$ 6.000 (Ana) e R$ 4.000 (Beto), com R$ 6.000 para as três primeiras partes.

| Forma | Contribuição | Livre de cada um |
|---|---|---|
| **Proporcional à renda** | Ana 3.600 · Beto 2.400 | Ana 2.400 · Beto 1.600 |
| **Meio a meio** | Ana 3.000 · Beto 3.000 | Ana 3.000 · Beto 1.000 |
| **Mesma sobra** | Ana 4.000 · Beto 2.000 | Ana 2.000 · Beto 2.000 |

**R5. Divisão do que foge do plano [N]**

Estouros e novos compromissos do casal são divididos assim:
- **Proporcional:** na proporção das rendas.
- **Meio a meio** e **Mesma sobra:** metade para cada um. Na "Mesma sobra", isso mantém os livres iniciais iguais.

**R6. Limites do plano [N]**
- **Falta dinheiro:** se as três partes passam da renda, o app mostra "faltam R$ X" e não ativa o plano.
- **Livre negativo para um:** com rendas de R$ 6.000 e R$ 2.500, meio a meio daria −R$ 500 a uma pessoa. O app não ativa e sugere outra forma.
- **Uma pessoa sem renda:** o app sugere "Mesma sobra". A divisão proporcional daria livre zero a ela. Nesse caso, a contribuição pode ficar negativa, o que significa receber do parceiro.
- **Nenhuma renda informada:** não há plano.

## 4. Onde cada gasto entra

**R7. A pergunta é "do casal ou seu?" [P]**

| Gasto | Vai para |
|---|---|
| Do casal, com valor esperado todo mês | Contas fixas |
| Do casal, parcelado | Contas fixas, uma parcela por mês |
| Do casal, qualquer outro | Dia a dia |
| Pessoal | Livre da pessoa |
| Pago com dinheiro de uma meta | Futuro (R12) |

**R8. Quem pagou não muda o livre [P]**

Quem pagou só importa para o acerto. Se Ana paga R$ 200 de algo que é de Beto, o livre de Beto cai R$ 200 e ele passa a dever R$ 200 a Ana. **[N]**

Um gasto pago por uma **conta conjunta** conta como pago pelos dois, na divisão da R5. **[N]**

**R9. Cartão [P]**
- A compra pesa no **mês da fatura**, parcela por parcela.
- Compra no dia do fechamento ou depois vai para a fatura seguinte, como o app já faz.
- **O mês da fatura é o mês do vencimento. [N]** Hoje o app usa o mês do fechamento. Exemplo: compra em 10/12, fechamento em 25/12 e vencimento em 05/01 pesa em **janeiro**, quando o dinheiro sai.
- Compra que cai na próxima fatura não reduz o livre deste mês. O app mostra "R$ X já usados de janeiro".

**R10. O que não é gasto [P]**

| Movimento | Tratamento |
|---|---|
| Pagamento da fatura | Neutro; as compras já contaram |
| Transferência entre contas próprias | Neutra |
| Transferência entre os parceiros | Entra no acerto (R18) |
| Aplicação em investimento | Aporte no Futuro (R12) |

- **Fatura de cartão que não está no app:** o pagamento é o único registro. Vai para "Revisar", e a pessoa cadastra as compras ou o aceita como um gasto único.
- Juros, multa e IOF são gasto e seguem o dono da compra ou da fatura. **[N]**

**R11. Estorno [P]**

Reduz o gasto original, no mesmo lugar. Não é renda. Se o mês já fechou, vale a R20.

**R12. Futuro**
- Aporte não é gasto e nunca aparece como dinheiro disponível. **[P]**
- Rendimento dos investimentos não altera o livre. **[P]**
- Gasto pago com uma meta, como a viagem planejada, reduz a meta. Não mexe no Dia a dia nem no livre. Se alguém adiantou o valor, a meta reembolsa essa pessoa, fora do acerto mensal. **[N]**
- Aporte acima do combinado, feito por uma pessoa, sai do livre dela. **[N]**

## 5. Durante o mês

**R13. O livre de cada pessoa**

```text
Livre agora = livre do plano
            − excesso trazido do mês anterior
            − sua parte nos estouros do casal
            − seus gastos pessoais do mês
```

Parcelas e assinaturas pessoais do mês já são descontadas no dia 1. **[N]**

**R14. Estouro do casal**
- Se o Dia a dia passa do valor reservado, o excesso reduz o livre dos dois. **[P]**
- Se as Contas fixas somam mais que o previsto, vale o mesmo. **[N]**
- As duas partes são avaliadas em separado: sobra em uma não cobre estouro na outra. **[N]** Assim, o livre não sobe e desce ao longo do mês.
- Compra conjunta parcelada fora do plano aumenta as Contas fixas do mês e, por isso, reduz o livre dos dois. Nos meses seguintes, ela já entra na conta do plano. **[N]**

**R15. Mudança de renda [P]**
- O app mostra o novo livre de cada um e só aplica com o aceite dos dois.
- Vale a partir do mês seguinte, salvo se os dois escolherem o mês atual. Meses fechados não mudam. **[N]**
- Renda extra fica fora do plano até os dois decidirem. Sem decisão, continua com quem recebeu. **[N]**

**R16. "Cabe no combinado?"**

A pessoa informa valor, parcelas, cartão ou à vista e de quem é. O app calcula o livre dos meses afetados, já com os compromissos conhecidos. **[P]**

| Resposta **[N]** | Quando |
|---|---|
| **Cabe** | Todos os envolvidos mantêm ao menos 20% do livre do plano em todos os meses |
| **Fica apertado** | Alguém fica abaixo de 20% em algum mês |
| **Não cabe** | Alguém fica negativo em algum mês |

O resultado mostra o pior mês e o efeito em cada pessoa. Simular não registra nada.

Exemplo: sofá de R$ 3.000 em 10x, divisão proporcional. Por 10 meses, Ana perde R$ 180 e Beto R$ 120 de livre.

## 6. Fechamento do mês

**R17. Para onde vai cada sobra**

| Situação | Destino |
|---|---|
| Sobra do livre | Futuro do casal **[V]** |
| Sobra do Dia a dia ou das Contas fixas | Futuro; o app sugere e os dois confirmam no fechamento **[P]** |
| Pessoa gastou além do livre | O excesso reduz o livre **dela** no mês seguinte **[P]** |

- O Futuro não paga excesso pessoal. **[P]**
- O valor descontado no mês seguinte fica com a pessoa, para repor o que ela usou a mais. **[N]**
- Um excesso maior que o livre do mês seguinte continua nos próximos. **[N]**
- As sobras vão para a meta principal, escolhida pelo casal. **[N]**

**R18. Acerto**

Para cada pessoa:

```text
Cabe a ela = contribuição do plano
           + sua parte nos estouros
           + seus gastos pessoais
           + sobra do seu livre

Já saiu    = tudo o que ela pagou, inclusive pelo outro
           + aportes que fez
           + transferências ao parceiro − transferências recebidas

Falta      = cabe a ela − já saiu
```

- Compras no cartão entram em "já saiu" no mês da fatura, como na R9. **[N]**
- **Falta positiva:** a pessoa transfere esse valor.
- **Falta negativa:** a pessoa recebe.
- A soma das duas faltas é o que ainda precisa ir para o Futuro.
- O app entrega a lista de transferências. **Ele não movimenta dinheiro. [P]**
- Quem não conseguir pagar tudo pode deixar uma pendência, que soma ao acerto seguinte. **[N]**

**R19. Passos do fechamento [N]**
1. A partir do dia 1, qualquer um inicia o fechamento do mês anterior.
2. O app pede a revisão dos itens pendentes.
3. Mostra sobras, excessos e transferências.
4. O outro confirma, e o mês fica fechado.

Sem a segunda confirmação, o mês continua aberto, e o app usa valores provisórios no seguinte.

**R20. Mês fechado não muda [P]**

Lançamento atrasado, correção ou estorno entra como "ajuste" no mês atual, na mesma parte e com o mesmo dono.

**R21. Primeiro mês [N]**

O casal pode começar em qualquer dia. O primeiro mês é de adaptação: mostra o resultado, mas não leva excesso para o seguinte e só gera transferências se os dois quiserem.

## 7. Centavos

**R22 [N]**
- Todo cálculo usa centavos inteiros.
- Ao dividir, a parte de quem criou o espaço é arredondada e a outra pessoa fica com o restante. R$ 100,01 em 60/40 vira R$ 60,01 e R$ 40,00.
- Parcelas: a diferença entra na primeira. R$ 1.000 em 3x vira 333,34 + 333,33 + 333,33. Se a fatura trouxer outro valor, vale o da fatura.

## 8. Exemplos que viram testes

Base: Ana R$ 6.000, Beto R$ 4.000, proporcional, Contas fixas 3.500, Dia a dia 1.500, Futuro 1.000. Livre inicial: Ana 2.400, Beto 1.600.

**E1. Mês com sobra.** Contas fixas 3.500 e Dia a dia 1.400. Gastos pessoais: Ana 2.250, Beto 1.300. Dos gastos conjuntos, Ana pagou 3.400 e Beto 1.500.

| | Ana | Beto |
|---|---|---|
| Sobra do livre | 150 | 300 |
| Cabe a cada um | 3.600 + 2.250 + 150 = 6.000 | 2.400 + 1.300 + 300 = 4.000 |
| Já saiu | 3.400 + 2.250 = 5.650 | 1.500 + 1.300 = 2.800 |
| Falta | **350** | **1.200** |

Futuro recebe 1.550: 1.000 do plano, 100 do Dia a dia, 150 de Ana e 300 de Beto.

**E2. Uma pessoa pagou quase tudo.** Igual ao E1, mas Ana pagou 4.300 e Beto 600 dos gastos conjuntos. Ana tem falta de −550 e Beto de 2.100. Beto transfere **550 para Ana** e **1.550 para o Futuro**.

**E3. Estouro do casal e excesso pessoal.** Dia a dia 1.700. Gastos pessoais: Ana 2.250, Beto 1.700. Dos gastos conjuntos, Ana pagou 3.400 e Beto 1.800.
- O estouro de 200 tira 120 de Ana e 80 de Beto.
- Ana termina com sobra de 30. Beto termina em −180.
- Beto começa o mês seguinte com 1.600 − 180 = **1.420**.
- Faltas: Ana 350 e Beto 680. Futuro recebe 1.030.

**E4. Conta fixa mais cara.** Contas fixas 3.600 e Dia a dia 1.500. Gastos pessoais: Ana 2.000, Beto 1.500. O excesso de 100 tira 60 de Ana e 40 de Beto. As sobras são 340 e 60, e o Futuro recebe 1.400.

**E5. Um pagou algo do outro.** Tudo conforme o plano, livre de ambos usado por completo e aporte de 1.000 já feito. Ana pagou 200 de um gasto pessoal de Beto. O livre de Beto cai 200, e no acerto ele transfere **200 para Ana**.

**E6. Mesma sobra com estouro.** Dia a dia 1.700. Livre inicial de 2.000 para cada um. O estouro tira 100 de cada, e ambos ficam com 1.900.

**E7. Cartão.** Compra em 10/12, fechamento 25 e vencimento 05: pesa em janeiro. Compra em 25/12: pesa em fevereiro. Pagar a fatura em 05/01 não muda nenhum livre.

**Verificações que valem para qualquer mês**
- Contribuições somadas = Contas fixas + Dia a dia + Futuro do plano.
- Faltas somadas = valor que ainda deve ir para o Futuro.
- Para quem não passou do livre, não trouxe excesso do mês anterior e não comprou no cartão para outra fatura, a falta é exatamente a renda que restou.
- Os dois parceiros veem os mesmos valores.

## 9. Caminhos considerados

| Caminho | Vantagem | Problema |
|---|---|---|
| Evoluir as telas atuais | Resultado mais cedo | Saldo antigo e livre se contradizem |
| **Novo núcleo na base atual (escolhido) [V]** | Uma só verdade; preserva o que funciona | Exige retirar ou refazer telas |
| Recomeçar do zero | Liberdade total | Perde login, convite, importação e acerto |

O cálculo fica em um módulo próprio, sem tela e sem banco. Ele recebe o plano e os lançamentos e devolve os números.

## 10. O que muda em relação ao app atual

- O acerto atual usa apenas gastos conjuntos. Passa a incluir Futuro, sobras e gastos pagos pelo outro.
- O mês do cartão passa do fechamento para o vencimento.
- "Meio a meio" por gasto dá lugar à forma única de divisão.
- As rendas precisam ser salvas de verdade; hoje a gravação não funciona.
- Aporte em meta deixa de ser um lançamento comum; hoje ele falha e, se funcionasse, aumentaria o saldo.

**Fica a critério de quem implementar:** nomes de tabelas e funções, organização dos arquivos e textos finais das telas, desde que as regras e os exemplos sejam respeitados.

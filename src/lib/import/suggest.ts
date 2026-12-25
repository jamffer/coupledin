import type { ImportTarget } from "./parse";

export type Suggestion = {
  category: string;
  type: "Entrada" | "Débito" | "Crédito";
  division: "Conjunta 50/50" | "Proporcional" | "Individual";
  /** Quando preenchido, o item provavelmente não deve virar lançamento. */
  ignoreReason?: string;
  /** false quando nenhuma regra reconheceu a descrição: o usuário precisa olhar. */
  confident: boolean;
};

// Primeira regra que casar vence. Fase 2: regras aprendidas do casal entram antes destas.
const CATEGORY_RULES: [RegExp, string][] = [
  [/mercado\s?livre|shopee|amazon|aliexpress|magalu|shein/i, "Outros"],
  [/ifood|rappi|restaurante|lanchonete|padaria|pizzaria|burger|mc ?donald|\bbar\b|cafeteria|supermercado|\bmercado\b|atacad|assai|carrefour|pao de acucar|hortifruti|acougue/i, "Alimentação"],
  [/\buber\b|99 ?(app|pop|taxi)|cabify|posto|combust|shell|ipiranga|petrobras|estacionamento|sem parar|veloe|pedagio|metro|onibus|bilhete unico/i, "Transporte"],
  [/drogaria|drogasil|farmacia|pague menos|raia|hospital|clinica|laborat|unimed|amil|odonto|consulta/i, "Saúde"],
  [/netflix|spotify|disney|hbo|max\.com|prime video|youtube|cinema|ingresso|steam|playstation|xbox|show|teatro|viagem|hotel|airbnb|booking/i, "Lazer"],
  [/aluguel|condominio|enel|light|cemig|copel|sabesp|agua|energia|luz|internet|vivo|claro|tim\b|net servicos|gas\b|comgas|iptu/i, "Moradia"],
];

const INCOME_RULES: [RegExp, string][] = [
  [/salario|folha|proventos|vencimentos/i, "Salário"],
  [/rendimento|juros|dividendo/i, "Rendimentos"],
  [/reembolso|estorno|devolucao/i, "Reembolso"],
  [/aluguel/i, "Aluguel recebido"],
];

const IGNORE_RULES: [RegExp, string][] = [
  [/pagamento (de )?fatura|pgto\.? fatura|pag\.? fatura|fatura (do )?cart/i, "Pagamento de fatura: as compras do cartão já entram pela fatura."],
  [/aplica[cç][aã]o|resgate|\brdb\b|\bcdb\b|poupan[cç]a|caixinha|transfer[eê]ncia entre contas|dinheiro guardado/i, "Movimentação entre contas ou investimento, não é gasto."],
];

// Dica do banco (Open Finance). Regra R10 de docs/regras-do-combinado.md.
const HINT_REASONS: Record<string, string> = {
  bill_payment:
    "Pagamento de fatura: se as compras do cartão já estão no app, ignore. Se o cartão não está no app, confirme como um gasto único.",
  own_transfer: "Transferência entre contas próprias: não é gasto.",
  investment: "Investimento: é aporte (registre em Investimentos), não gasto.",
};

function normalize(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function suggestFor(item: {
  description: string;
  amount: number;
  target: ImportTarget;
  /** Dica do banco: bill_payment, own_transfer ou investment. */
  hint?: string | null;
}): Suggestion {
  const text = normalize(item.description);
  const isInflow = item.amount > 0;

  const hintReason = item.hint ? HINT_REASONS[item.hint] : undefined;
  if (hintReason && item.target === "account") {
    return {
      category: "Outros",
      type: isInflow ? "Entrada" : "Débito",
      division: "Individual",
      ignoreReason: hintReason,
      confident: true,
    };
  }

  // Entrada no cartão nunca vira lançamento (o banco também recusa): pagamento da fatura já
  // contou nas compras (R10); estorno ainda não abate a compra no app (R11).
  if (item.target === "card" && isInflow) {
    const isPayment = item.hint === "bill_payment" || /pagamento|pgto/i.test(text);
    return {
      category: "Outros",
      type: "Crédito",
      division: "Conjunta 50/50",
      ignoreReason: isPayment
        ? "Pagamento da fatura: não é gasto, as compras já contaram. Ignore este item."
        : "Estorno ou crédito na fatura: o app ainda não abate estornos. Ignore este item.",
      confident: true,
    };
  }

  for (const [re, reason] of IGNORE_RULES) {
    if (re.test(text)) {
      return {
        category: "Outros",
        type: isInflow ? "Entrada" : "Débito",
        division: "Individual",
        ignoreReason: reason,
        confident: true,
      };
    }
  }

  if (isInflow) {
    const category = INCOME_RULES.find(([re]) => re.test(text))?.[1];
    return {
      category: category ?? "Outros ganhos",
      type: "Entrada",
      division: "Individual",
      confident: !!category,
    };
  }

  const type = item.target === "card" ? "Crédito" : "Débito";
  for (const [re, category] of CATEGORY_RULES) {
    if (re.test(text)) {
      // Marketplaces vendem de tudo: a categoria é um palpite fraco.
      return { category, type, division: "Conjunta 50/50", confident: category !== "Outros" };
    }
  }
  return { category: "Outros", type, division: "Conjunta 50/50", confident: false };
}

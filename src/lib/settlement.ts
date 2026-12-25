import { monthKey } from "@/lib/dates";
import { normalizeTransactionType } from "@/lib/transaction-types";

export type SettlementTx = {
  amount: number;
  type: string;
  division: string;
  date: string;
  billing_date?: string | null;
  card_id?: string | null;
  responsible_id?: string | null;
};

export type DivisionModel = "proportional" | "fixed";

export type CoupleSettings = {
  divisionModel?: DivisionModel | string;
  /** Renda mensal por id de perfil. */
  incomes?: Record<string, number>;
  /** Formato antigo, relativo a quem salvou. Só lido como fallback. */
  incomeA?: number;
  incomeB?: number;
} | null | undefined;

/** Mês em que a despesa pesa no acerto: crédito conta no mês da fatura. */
export function settlementMonth(t: SettlementTx): string {
  const isCredit = normalizeTransactionType(t.type, t.card_id) === "Crédito";
  return monthKey(isCredit && t.billing_date ? t.billing_date : t.date);
}

export function isJointExpense(t: SettlementTx): boolean {
  return normalizeTransactionType(t.type, t.card_id) !== "Entrada" && t.division !== "Individual";
}

export function computeSettlement({
  transactions,
  month,
  userId,
  userShare,
}: {
  transactions: SettlementTx[];
  /** "YYYY-MM" */
  month: string;
  userId: string | undefined;
  /** Fração (0..1) que cabe ao usuário nas despesas "Proporcional". */
  userShare: number;
}) {
  const joint = transactions.filter((t) => isJointExpense(t) && settlementMonth(t) === month);
  const value = (t: SettlementTx) => Math.abs(t.amount || 0);

  const totalJoint = joint.reduce((acc, t) => acc + value(t), 0);
  const userShouldPay = joint.reduce(
    (acc, t) => acc + value(t) * (t.division === "Proporcional" ? userShare : 0.5),
    0,
  );
  const userPaid = joint
    .filter((t) => !!userId && t.responsible_id === userId)
    .reduce((acc, t) => acc + value(t), 0);

  const round = (n: number) => Math.round(n * 100) / 100;
  const diff = round(userPaid - userShouldPay);

  return {
    jointExpenses: joint,
    totalJoint: round(totalJoint),
    userShouldPay: round(userShouldPay),
    partnerShouldPay: round(totalJoint - userShouldPay),
    userPaid: round(userPaid),
    /** > 0: o parceiro deve ao usuário. < 0: o usuário deve ao parceiro. */
    diff,
    settlementAmount: Math.abs(diff),
  };
}

export function resolveIncomes(
  settings: CoupleSettings,
  userId: string | undefined,
  partnerId: string | undefined,
): { user: number; partner: number } {
  const incomes = settings?.incomes;
  if (incomes && (userId || partnerId)) {
    return {
      user: Number((userId && incomes[userId]) || 0),
      partner: Number((partnerId && incomes[partnerId]) || 0),
    };
  }
  return { user: Number(settings?.incomeA || 0), partner: Number(settings?.incomeB || 0) };
}

export function resolveUserShare(
  model: string | undefined,
  incomes: { user: number; partner: number },
): number {
  if (model === "fixed") return 0.5;
  const total = incomes.user + incomes.partner;
  return total > 0 ? incomes.user / total : 0.5;
}

/**
 * Fração que cabe ao usuário, ou null enquanto as configurações não carregam:
 * sem elas não dá para confirmar um acerto. Se a renda de alguém nunca foi
 * informada, divide meio a meio em vez de cobrar tudo de quem informou.
 */
export function resolveSettlementShare(
  settings: CoupleSettings,
  userId: string | undefined,
  partnerId: string | undefined,
): number | null {
  if (settings === undefined) return null;
  const known = settings?.incomes
    ? [userId, partnerId].every((id) => !!id && settings.incomes?.[id] != null)
    : settings?.incomeA != null && settings?.incomeB != null;
  if (!known) return 0.5;
  return resolveUserShare(settings?.divisionModel, resolveIncomes(settings, userId, partnerId));
}

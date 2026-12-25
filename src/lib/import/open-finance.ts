/** Regras da fila Revisar para lançamentos vindos do banco (Open Finance / Pluggy). */
type BankItem = {
  external_id: string;
  target: "account" | "card";
  card_id: string | null;
  pluggy_account_id?: string | null;
};

export function isFromBank(item: Pick<BankItem, "external_id">): boolean {
  return item.external_id.startsWith("pluggy:");
}

/**
 * Motivo para não confirmar ainda, ou null. Igual à regra do banco (confirm_import_items):
 * compra de cartão do banco precisa de um cartão do app ligado, para cair na fatura certa (R9).
 */
export function confirmBlock(item: BankItem, type: string): string | null {
  if (type === "Crédito" && item.pluggy_account_id && !item.card_id) {
    return "Ligue este cartão do banco a um cartão do app em Cartões para confirmar.";
  }
  return null;
}

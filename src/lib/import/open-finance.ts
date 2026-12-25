/** Regras da fila Revisar para lançamentos vindos do banco (Open Finance / Pluggy). */
type BankItem = {
  external_id: string;
  target: "account" | "card";
  card_id: string | null;
  pluggy_account_id?: string | null;
  amount: number;
};

export function isFromBank(item: Pick<BankItem, "external_id">): boolean {
  return item.external_id.startsWith("pluggy:");
}

export type ConfirmBlock = {
  text: string;
  /** true quando a saída é ligar o cartão em Cartões. */
  linkCards: boolean;
};

/**
 * Motivo para não confirmar, ou null. Igual às regras do banco (confirm_import_items):
 * - entrada no cartão (pagamento da fatura ou estorno), de qualquer origem: só ignorar. Como
 *   gasto contaria a fatura duas vezes (R10) ou o estorno como compra (R11);
 * - compra de cartão do banco precisa de um cartão do app ligado, para cair na fatura certa (R9).
 */
export function confirmBlock(item: BankItem, type: string): ConfirmBlock | null {
  if (item.target === "card" && item.amount > 0) {
    return {
      text: "Pagamento de fatura ou estorno no cartão não vira lançamento: ignore este item.",
      linkCards: false,
    };
  }
  if (type === "Crédito" && item.pluggy_account_id && !item.card_id) {
    return {
      text: "Ligue este cartão do banco a um cartão do app em Cartões para confirmar.",
      linkCards: true,
    };
  }
  return null;
}

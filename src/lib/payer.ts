/**
 * Quem PAGOU um lançamento (responsible_id), para mostrar nome e foto certos.
 *
 * O join `profiles!user_id` traz quem CADASTROU; não serve para a coluna "Responsável".
 * Lançamentos antigos sem responsible_id usam o nome gravado em `responsible`.
 */
export type PayerMember = { id: string; display_name?: string | null; avatar_url?: string | null };

export type PayerTx = {
  user_id?: string | null;
  responsible_id?: string | null;
  responsible?: string | null;
};

export function payerOf(
  tx: PayerTx,
  members: ReadonlyArray<PayerMember | null | undefined>,
): { name: string; avatarUrl: string | undefined } {
  const member = tx.responsible_id
    ? members.find((m) => m?.id === tx.responsible_id)
    : undefined;
  if (member) {
    return {
      name: member.display_name || tx.responsible || "Desconhecido",
      avatarUrl: member.avatar_url || undefined,
    };
  }
  return { name: tx.responsible || "Desconhecido", avatarUrl: undefined };
}

const ALREADY_IN_COUPLE =
  "Você já está em um espaço de casal. Para entrar no espaço do seu par, fale com o suporte.";

/** Traduz o erro de join_couple_with_invite para o casal; nunca mostra o texto cru do banco. */
export function inviteErrorMessage(error: { message?: string } | null | undefined): string {
  const message = error?.message ?? "";
  if (message.includes("INVITE_CODE_NOT_FOUND")) return "Código de convite não encontrado ou já utilizado.";
  if (message.includes("COUPLE_SPACE_FULL")) return "Este espaço já está completo (limite de 2 pessoas).";
  if (message.includes("ALREADY_IN_COUPLE") || message.includes("couple_id cannot be")) return ALREADY_IN_COUPLE;
  return "Ocorreu um erro ao entrar no espaço.";
}

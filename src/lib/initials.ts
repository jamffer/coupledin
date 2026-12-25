/**
 * Iniciais para o avatar quando a pessoa não tem foto.
 * Feito no próprio app: o nome do casal não sai para nenhum serviço externo.
 */
export function initialsOf(name: string | null | undefined, fallback = "?"): string {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return Array.from(parts[0]).slice(0, 2).join("").toUpperCase();
  const first = Array.from(parts[0])[0];
  const last = Array.from(parts[parts.length - 1])[0];
  return `${first}${last}`.toUpperCase();
}

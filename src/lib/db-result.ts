export const NOTHING_CHANGED =
  "Nada foi alterado: o item não existe mais ou você não tem permissão para mudá-lo.";

/**
 * Para update/delete de registros com `.select("id")`: a RLS do Supabase não dá erro quando
 * barra a mudança, só devolve 0 linhas. Sem esta checagem o app diria "salvo" sem salvar.
 */
export function requireRows<T>(rows: T[] | null | undefined, message: string = NOTHING_CHANGED): T[] {
  if (!rows || rows.length === 0) throw new Error(message);
  return rows;
}

// Quem do casal vem primeiro nos cálculos (R22), com o mesmo desempate do banco (QA R4).
import { supabase } from "@/integrations/supabase/client";
import { firstPerson } from "@/lib/combinado";

export async function fetchFirstPerson(coupleId: string): Promise<string | null> {
  const [couple, members] = await Promise.all([
    supabase.from("couples").select("created_by").eq("id", coupleId).limit(1),
    supabase.from("profiles").select("id, created_at").eq("couple_id", coupleId),
  ]);
  if (couple.error) throw couple.error;
  if (members.error) throw members.error;
  const createdBy = (couple.data as { created_by: string | null }[] | null)?.[0]?.created_by ?? null;
  return firstPerson(createdBy, (members.data ?? []) as { id: string; created_at: string }[]);
}

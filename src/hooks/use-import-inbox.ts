import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/use-profile";
import { requireRows } from "@/lib/db-result";
import { type ImportTarget, type ParsedRow } from "@/lib/import";

export type ImportItem = {
  id: string;
  external_id: string;
  date: string;
  description: string;
  amount: number;
  target: ImportTarget;
  card_id: string | null;
  responsible_id: string | null;
  created_at: string;
  /** Open Finance: conta do banco de onde veio e dica do banco (fatura, transferência, investimento). */
  pluggy_account_id?: string | null;
  hint?: string | null;
};

export type ReviewDecision = {
  id: string;
  category: string;
  division: string;
  type: "Entrada" | "Débito" | "Crédito";
  responsible_id: string | null;
  description?: string;
};

const PENDING_KEY = "import-inbox";

export function usePendingImports() {
  const { profile } = useProfile();
  return useQuery({
    queryKey: [PENDING_KEY, profile?.couple_id],
    queryFn: async (): Promise<ImportItem[]> => {
      if (!profile?.couple_id) return [];
      const { data, error } = await supabase
        .from("import_items")
        .select(
          "id, external_id, date, description, amount, target, card_id, responsible_id, created_at, pluggy_account_id, hint",
        )
        .eq("couple_id", profile.couple_id)
        .eq("status", "pending")
        .order("date", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []).map((row) => ({ ...row, amount: Number(row.amount) })) as ImportItem[];
    },
    enabled: !!profile?.couple_id,
  });
}

/** Prefixo que separa ids de contas diferentes: o mesmo FITID em dois bancos não colide. */
function scopeFor(target: ImportTarget, cardId: string | null, ownerId: string) {
  return target === "card" ? `card:${cardId}` : `acct:${ownerId}`;
}

export function useImportInbox() {
  const { profile } = useProfile();
  const queryClient = useQueryClient();

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: [PENDING_KEY] });
  };

  const importRows = useMutation({
    mutationFn: async (input: {
      fileName: string;
      target: ImportTarget;
      cardId: string | null;
      ownerId: string;
      rows: ParsedRow[];
    }) => {
      if (!profile?.couple_id) throw new Error("Espaço do casal não encontrado.");
      const coupleId = profile.couple_id;
      const scope = scopeFor(input.target, input.cardId, input.ownerId);

      const { data: batch, error: batchError } = await supabase
        .from("import_batches")
        .insert({
          couple_id: coupleId,
          file_name: input.fileName.slice(0, 200),
          target: input.target,
          card_id: input.cardId,
          item_count: input.rows.length,
        })
        .select("id")
        .single();
      if (batchError) throw batchError;

      // Linhas já importadas antes (pendentes, confirmadas ou ignoradas) são puladas.
      const { data: inserted, error } = await supabase
        .from("import_items")
        .upsert(
          input.rows.map((row) => ({
            couple_id: coupleId,
            batch_id: batch.id,
            external_id: `${scope}:${row.externalId}`,
            date: row.date,
            description: row.description.slice(0, 300),
            amount: Math.round(row.amount * 100) / 100,
            target: input.target,
            card_id: input.target === "card" ? input.cardId : null,
            responsible_id: input.ownerId,
          })),
          { onConflict: "couple_id,external_id", ignoreDuplicates: true },
        )
        .select("id");
      if (error) throw error;

      const added = inserted?.length ?? 0;
      return { added, skipped: input.rows.length - added };
    },
    onSuccess: refresh,
  });

  const confirm = useMutation({
    mutationFn: async (decisions: ReviewDecision[]) => {
      const { data, error } = await supabase.rpc("confirm_import_items", { p_items: decisions });
      if (error) throw error;
      return data as number;
    },
    onSuccess: () => {
      refresh();
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["active-months"] });
      queryClient.invalidateQueries({ queryKey: ["cards"] });
    },
  });

  const ignore = useMutation({
    mutationFn: async (ids: string[]) => {
      const { data, error } = await supabase
        .from("import_items")
        .update({ status: "ignored", reviewed_by: profile?.id ?? null, reviewed_at: new Date().toISOString() })
        .in("id", ids)
        .eq("status", "pending")
        .select("id");
      if (error) throw error;
      requireRows(data);
    },
    onSuccess: refresh,
  });

  return { importRows, confirm, ignore };
}

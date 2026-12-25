// Lançamentos do casal sem classificação no combinado (part nula): o destino do
// "itens para revisar" da tela inicial (revisão do QA no PR #10, ressalva 3).
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { TransactionModal } from "@/components/transaction-modal";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/use-profile";
import type { Transaction } from "@/hooks/use-finance-store";
import { formatImportDate } from "@/components/import/import-statement-dialog";
import { formatCurrency } from "@/lib/utils";

export function UnclassifiedList() {
  const { profile, partnerProfile } = useProfile();
  const coupleId = profile?.couple_id;
  const [editing, setEditing] = useState<Transaction | null>(null);

  const { data: rows = [], isError, refetch, isFetching } = useQuery({
    queryKey: ["transactions", "unclassified", coupleId],
    enabled: !!coupleId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .eq("couple_id", coupleId!)
        .is("part", null)
        .order("date", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as Transaction[];
    },
  });

  if (isError) {
    // Ressalva 2 do QA no PR #10: antes a lista sumia sem aviso quando a leitura falhava.
    return (
      <section role="alert" className="space-y-3 rounded-2xl border p-4">
        <p className="font-medium">Não deu para carregar os lançamentos sem classificação.</p>
        <p className="text-sm text-muted-foreground">Confira a internet e tente de novo.</p>
        <Button
          size="sm"
          variant="outline"
          className="min-h-11 rounded-xl"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          Tentar de novo
        </Button>
      </section>
    );
  }

  if (rows.length === 0) return null;
  const partnerName = partnerProfile?.display_name || "Seu par";

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-bold">Sem classificação no combinado</h2>
        <p className="text-sm text-muted-foreground">
          Diga se cada um é do casal, de um de vocês ou se não é gasto. Assim o livre de cada um sai certo.
        </p>
      </div>
      <ul className="space-y-2">
        {rows.map((tx) => (
          <li key={tx.id} className="flex flex-wrap items-center gap-3 rounded-2xl border p-4">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{tx.description}</p>
              <p className="text-xs text-muted-foreground">{formatImportDate(tx.date)}</p>
            </div>
            <span className="shrink-0 font-semibold tabular-nums">{formatCurrency(tx.amount)}</span>
            {tx.user_id === profile?.id ? (
              <Button
                size="sm"
                className="min-h-11 rounded-xl"
                aria-label={`Classificar ${tx.description}`}
                onClick={() => setEditing(tx)}
              >
                Classificar
              </Button>
            ) : (
              // Por enquanto só quem lançou pode editar (RLS); liberar para o par depende do fundador.
              <p className="w-full text-xs text-muted-foreground sm:w-auto">
                {partnerName} lançou: só quem lançou pode classificar.
              </p>
            )}
          </li>
        ))}
      </ul>
      <TransactionModal isOpen={!!editing} onClose={() => setEditing(null)} editingTx={editing} />
    </section>
  );
}

import { Landmark } from "lucide-react";
import { toast } from "sonner";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCoupleCards, useLinkPluggyCard, usePluggyAccounts } from "@/hooks/use-pluggy-data";
import { toPtBrErrorMessage } from "@/lib/error-messages";
import { isOpenFinanceEnabled } from "@/lib/features";

/**
 * Liga cada cartão lido do banco (Pluggy) a um cartão do app. Sem isso, as compras do cartão do
 * banco não confirmam na fila Revisar: o mês da fatura depende do fechamento do cartão do app.
 */
export function PluggyCardLinks() {
  const enabled = isOpenFinanceEnabled();
  const accounts = usePluggyAccounts(enabled);
  const cards = useCoupleCards(enabled);
  const link = useLinkPluggyCard();

  if (!enabled) return null;
  const bankCards = (accounts.data ?? []).filter((a) => a.type === "CREDIT");
  if (bankCards.length === 0) return null;

  const onChange = async (accountId: string, value: string) => {
    try {
      await link.mutateAsync({ accountId, cardId: value || null });
      toast.success(value ? "Cartão ligado." : "Ligação removida.");
    } catch (error) {
      toast.error(toPtBrErrorMessage(error, "Não foi possível ligar o cartão."));
    }
  };

  return (
    <Card className="apple-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Landmark className="h-5 w-5" /> Cartões do banco (Open Finance)
        </CardTitle>
        <CardDescription>
          Ligue cada cartão do banco a um cartão do app. As compras dele só podem ser confirmadas em
          Revisar depois disso, para cair na fatura certa.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {bankCards.map((acc) => {
            const label = `${acc.name}${acc.number_last4 ? ` •••• ${acc.number_last4}` : ""}`;
            return (
              <li
                key={acc.id}
                className="flex flex-col gap-2 rounded-2xl bg-muted/40 p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <span>
                  <span className="font-bold">{label}</span>
                  {!acc.card_id && (
                    <span className="block text-xs text-amber-600 dark:text-amber-400">
                      Ainda não ligado
                    </span>
                  )}
                </span>
                <select
                  aria-label={`Cartão do app para ${acc.name}`}
                  className="h-10 rounded-xl border bg-background px-3 text-sm"
                  value={acc.card_id ?? ""}
                  disabled={link.isPending}
                  onChange={(e) => onChange(acc.id, e.target.value)}
                >
                  <option value="">Escolha o cartão do app</option>
                  {(cards.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.last_four ? ` •••• ${c.last_four}` : ""}
                    </option>
                  ))}
                </select>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

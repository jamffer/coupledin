import { Landmark } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePluggyInvestments } from "@/hooks/use-pluggy-data";
import { isOpenFinanceEnabled } from "@/lib/features";
import { formatCurrency } from "@/lib/utils";

const TYPE_LABEL: Record<string, string> = {
  FIXED_INCOME: "Renda fixa",
  SECURITY: "Previdência",
  MUTUAL_FUND: "Fundo",
  EQUITY: "Ações",
  COE: "COE",
  ETF: "ETF",
  OTHER: "Outro",
};

/** "2028-03-01" vira "01/03/2028" sem passar por fuso horário. */
function brDate(isoDay: string): string {
  const [year, month, day] = isoDay.split("-");
  return `${day}/${month}/${year}`;
}

/**
 * Investimentos lidos do banco pela Pluggy. Só leitura e separado da carteira manual,
 * para não contar duas vezes o que o casal já cadastrou à mão.
 */
export function OpenFinanceInvestments() {
  const enabled = isOpenFinanceEnabled();
  const query = usePluggyInvestments(enabled);

  if (!enabled) return null;
  const rows = query.data ?? [];
  if (!query.isError && rows.length === 0) return null;

  const total = rows.reduce((sum, row) => sum + Number(row.balance ?? 0), 0);

  return (
    <Card className="apple-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Landmark className="h-5 w-5" /> Do banco (Open Finance)
        </CardTitle>
        <CardDescription>
          Lidos do banco pela Pluggy. Não entram na carteira acima nem nos gráficos.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {query.isError ? (
          <p className="text-sm text-muted-foreground">
            Não foi possível carregar os investimentos do banco agora.
          </p>
        ) : (
          <>
            <ul className="space-y-2">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className="flex items-start justify-between gap-2 rounded-2xl bg-muted/40 p-4 text-sm"
                >
                  <span>
                    <span className="font-bold">{row.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {[
                        row.type ? (TYPE_LABEL[row.type] ?? row.type) : null,
                        row.institution,
                        row.due_date ? `vence ${brDate(row.due_date)}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-bold tabular-nums">
                      {row.balance != null ? formatCurrency(row.balance) : "—"}
                    </span>
                    {row.amount_profit != null && (
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        rendeu {formatCurrency(row.amount_profit)}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <p className="flex justify-between text-sm font-bold">
              <span>Total no banco</span>
              <span className="tabular-nums">{formatCurrency(total)}</span>
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

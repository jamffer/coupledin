import { lazy, Suspense, useState } from "react";
import { Landmark, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { PluggyPortal } from "@/components/pluggy-portal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePluggyAccounts } from "@/hooks/use-pluggy-data";
import { usePluggyItems } from "@/hooks/use-pluggy-items";
import { isOpenFinanceEnabled } from "@/lib/features";
import { pluggyErrorMessage } from "@/lib/pluggy/messages";
import {
  createPluggyConnectToken,
  refreshPluggyData,
  registerPluggyItem,
} from "@/lib/pluggy/pluggy.functions";
import { formatCurrency } from "@/lib/utils";

// O widget mexe em `window` ao ser importado: carrega só no navegador, ao clicar.
const PluggyConnect = lazy(() =>
  import("react-pluggy-connect").then((m) => ({ default: m.PluggyConnect })),
);

const STATUS_LABEL: Record<string, string> = {
  UPDATED: "Conectado",
  UPDATING: "Atualizando",
  LOGIN_ERROR: "Precisa entrar de novo",
  OUTDATED: "Desatualizado",
  WAITING_USER_INPUT: "Aguardando você",
  WAITING_USER_ACTION: "Aguardando você",
  MERGING: "Atualizando",
};

const DATE_TIME = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** "2027-01-10" vira "10/01" sem passar por fuso horário. */
function dayMonth(isoDay: string): string {
  const [, month, day] = isoDay.split("-");
  return `${day}/${month}`;
}

/** Conectar banco pela Pluggy. Atrás da chave VITE_ENABLE_OPEN_FINANCE (desligada). */
export function OpenFinanceCard() {
  const enabled = isOpenFinanceEnabled();
  const items = usePluggyItems(enabled);
  const accounts = usePluggyAccounts(enabled);
  const [refreshing, setRefreshing] = useState(false);
  const [session, setSession] = useState<{ accessToken: string; includeSandbox: boolean } | null>(
    null,
  );
  const [opening, setOpening] = useState(false);

  if (!enabled) return null;

  const open = async () => {
    setOpening(true);
    try {
      // POST com a sessão; o servidor decide o usuário e se mostra o banco de teste.
      const result = await createPluggyConnectToken();
      setSession(result ?? null);
    } catch (error) {
      toast.error(pluggyErrorMessage(error, "Não foi possível abrir a conexão com o banco."));
    } finally {
      setOpening(false);
    }
  };

  const onSuccess = async ({ item }: { item: { id: string } }) => {
    try {
      await registerPluggyItem({ data: { itemId: item.id } });
      toast.success("Banco conectado.");
      await items.refetch();
    } catch (error) {
      toast.error(pluggyErrorMessage(error, "Não foi possível salvar a conexão."));
    } finally {
      setSession(null);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      const result = await refreshPluggyData();
      if (result?.skipped) toast.success("Os dados já estão atualizados.");
      else if (result && result.failed > 0 && result.updated === 0)
        toast.error("O banco não respondeu agora. Tente de novo em instantes.");
      else toast.success("Dados do banco atualizados.");
      await Promise.all([items.refetch(), accounts.refetch()]);
    } catch (error) {
      toast.error(pluggyErrorMessage(error, "Não foi possível atualizar os dados do banco."));
    } finally {
      setRefreshing(false);
    }
  };

  const onError = ({ code, data }: { message: string; code?: string; data?: unknown }) => {
    // Erros dentro do widget (senha errada etc.) ele mesmo mostra. Aqui só o que o impede de abrir.
    if (code || !data) {
      toast.error("Não foi possível abrir a conexão com o banco.");
      setSession(null);
    }
  };

  return (
    <Card className="apple-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Landmark className="h-5 w-5" /> Open Finance (teste)
        </CardTitle>
        <CardDescription>
          Saldos, cartões e investimentos lidos do banco pela Pluggy. Os dois veem; só o servidor
          grava.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {items.isError && (
          <p className="text-sm text-muted-foreground">
            Não foi possível carregar os bancos conectados agora.
          </p>
        )}
        {(items.data ?? []).length > 0 && (
          <ul className="space-y-2">
            {(items.data ?? []).map((row) => (
              <li key={row.id} className="space-y-2 rounded-2xl bg-muted/40 p-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-bold">{row.connector_name ?? "Banco"}</span>
                  <span className="text-muted-foreground">
                    {STATUS_LABEL[row.status] ?? row.status}
                  </span>
                </div>
                {row.data_synced_at && (
                  <p className="text-xs text-muted-foreground">
                    Atualizado em {DATE_TIME.format(new Date(row.data_synced_at))}
                  </p>
                )}
                <ul className="space-y-1">
                  {(accounts.data ?? [])
                    .filter((acc) => acc.item_id === row.item_id)
                    .map((acc) => (
                      <li key={acc.id} className="flex items-start justify-between gap-2">
                        <span>
                          <span>{acc.name}</span>
                          {acc.number_last4 && (
                            <span className="text-muted-foreground"> •••• {acc.number_last4}</span>
                          )}
                          {acc.type === "CREDIT" && (
                            <span className="block text-xs text-muted-foreground">
                              {acc.available_credit_limit != null &&
                                `Disponível ${formatCurrency(acc.available_credit_limit)}`}
                              {acc.bill_due_date && ` · vence ${dayMonth(acc.bill_due_date)}`}
                            </span>
                          )}
                        </span>
                        <span className="font-bold tabular-nums">
                          {acc.balance != null ? formatCurrency(acc.balance) : "—"}
                        </span>
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={open} disabled={opening || session !== null}>
            {opening ? "Abrindo..." : "Conectar banco"}
          </Button>
          <Button variant="outline" onClick={refresh} disabled={refreshing}>
            <RefreshCw className={refreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            {refreshing ? "Atualizando..." : "Atualizar"}
          </Button>
        </div>
        {session && (
          // Fora do card: o backdrop-filter dele prendia o modal e o deixava minúsculo no celular.
          <PluggyPortal>
            <Suspense fallback={null}>
              <PluggyConnect
                connectToken={session.accessToken}
                includeSandbox={session.includeSandbox}
                onSuccess={onSuccess}
                onError={onError}
                onClose={() => setSession(null)}
              />
            </Suspense>
          </PluggyPortal>
        )}
      </CardContent>
    </Card>
  );
}

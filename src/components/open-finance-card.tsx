import { lazy, Suspense, useState } from "react";
import { Landmark } from "lucide-react";
import { toast } from "sonner";

import { PluggyPortal } from "@/components/pluggy-portal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePluggyItems } from "@/hooks/use-pluggy-items";
import { isOpenFinanceEnabled } from "@/lib/features";
import { pluggyErrorMessage } from "@/lib/pluggy/messages";
import { createPluggyConnectToken, registerPluggyItem } from "@/lib/pluggy/pluggy.functions";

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

/** Conectar banco pela Pluggy. Atrás da chave VITE_ENABLE_OPEN_FINANCE (desligada). */
export function OpenFinanceCard() {
  const enabled = isOpenFinanceEnabled();
  const items = usePluggyItems(enabled);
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
          Conecte a conta do banco pela Pluggy. O casal vê as conexões; nenhum dado é importado ainda.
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
              <li
                key={row.id}
                className="flex items-center justify-between rounded-2xl bg-muted/40 p-4 text-sm"
              >
                <span className="font-bold">{row.connector_name ?? "Banco"}</span>
                <span className="text-muted-foreground">
                  {STATUS_LABEL[row.status] ?? row.status}
                </span>
              </li>
            ))}
          </ul>
        )}
        <Button onClick={open} disabled={opening || session !== null}>
          {opening ? "Abrindo..." : "Conectar banco"}
        </Button>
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

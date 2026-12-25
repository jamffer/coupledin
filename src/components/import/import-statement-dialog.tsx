import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileUp, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/use-profile";
import { useImportInbox } from "@/hooks/use-import-inbox";
import { parseStatement, type ImportTarget, type ParsedRow } from "@/lib/import";
import { parseLocalDate } from "@/lib/dates";
import { toPtBrErrorMessage } from "@/lib/error-messages";
import { formatCurrency } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const ACCOUNT = "account";

export function ImportStatementDialog({ trigger }: { trigger?: React.ReactNode }) {
  const { profile, partnerProfile } = useProfile();
  const { importRows } = useImportInbox();
  const [open, setOpen] = useState(false);
  const [destination, setDestination] = useState<string>(ACCOUNT);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [rawText, setRawText] = useState<string | null>(null);

  const { data: cards = [] } = useQuery({
    queryKey: ["import-cards", profile?.couple_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cards")
        .select("id, name, owner_id, closing_day")
        .eq("couple_id", profile!.couple_id!)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: open && !!profile?.couple_id,
  });

  const target: ImportTarget = destination === ACCOUNT ? "account" : "card";
  const selectedCard = cards.find((c) => c.id === destination);
  const effectiveOwner = ownerId ?? selectedCard?.owner_id ?? profile?.id ?? null;

  // Reinterpreta quando o destino muda: em fatura de cartão o sinal é invertido.
  const parsed = useMemo((): { rows: ParsedRow[]; error?: string } => {
    if (rawText === null) return { rows: [] };
    try {
      return { rows: parseStatement(fileName, rawText, target) };
    } catch (err) {
      return { rows: [], error: err instanceof Error ? err.message : "Arquivo inválido." };
    }
  }, [rawText, fileName, target]);

  const period = useMemo(() => {
    if (!parsed.rows.length) return null;
    const dates = parsed.rows.map((r) => r.date).sort();
    const f = (d: string) => format(parseLocalDate(d), "dd/MM/yyyy");
    return `${f(dates[0])} a ${f(dates[dates.length - 1])}`;
  }, [parsed.rows]);

  const reset = () => {
    setRawText(null);
    setFileName("");
    setOwnerId(null);
    setDestination(ACCOUNT);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Arquivo grande demais (máximo 5 MB).");
      return;
    }
    const buffer = await file.arrayBuffer();
    // Muitos bancos brasileiros ainda exportam em Latin-1: se UTF-8 falhar, tenta ele.
    let text = new TextDecoder("utf-8").decode(buffer);
    if (text.includes("\uFFFD")) text = new TextDecoder("windows-1252").decode(buffer);
    setFileName(file.name);
    setRawText(text);
  };

  const handleSubmit = async () => {
    if (!effectiveOwner || !parsed.rows.length) return;
    try {
      const { added, skipped } = await importRows.mutateAsync({
        fileName,
        target,
        cardId: target === "card" ? destination : null,
        ownerId: effectiveOwner,
        rows: parsed.rows,
      });
      toast.success(
        added
          ? `${added} lançamento(s) enviados para revisão.${skipped ? ` ${skipped} já tinham sido importados.` : ""}`
          : "Todas as linhas deste arquivo já tinham sido importadas.",
      );
      setOpen(false);
      reset();
    } catch (err) {
      toast.error(toPtBrErrorMessage(err, "Não foi possível importar o arquivo."));
    }
  };

  const people = [profile, partnerProfile].filter(Boolean) as { id: string; display_name: string | null }[];

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) reset();
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="rounded-xl gap-2">
            <FileUp size={16} /> Importar extrato
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Importar extrato</DialogTitle>
          <DialogDescription>
            Arquivo OFX ou CSV exportado do app ou site do banco. Nada é lançado direto: tudo passa
            pela revisão antes.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="statement-file">Arquivo</Label>
            <input
              id="statement-file"
              type="file"
              accept=".ofx,.csv,.txt,text/csv"
              onChange={(e) => handleFile(e.target.files?.[0])}
              className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:text-primary file:font-medium"
            />
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Lock size={12} /> O arquivo é lido no seu navegador; só as linhas interpretadas são salvas.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>De onde é</Label>
              <Select value={destination} onValueChange={(v) => { setDestination(v); setOwnerId(null); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ACCOUNT}>Extrato de conta</SelectItem>
                  {cards.map((card) => (
                    <SelectItem key={card.id} value={card.id}>Fatura · {card.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>De quem é a conta</Label>
              <Select value={effectiveOwner ?? undefined} onValueChange={setOwnerId}>
                <SelectTrigger><SelectValue placeholder="Escolha" /></SelectTrigger>
                <SelectContent>
                  {people.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.id === profile?.id ? `${p.display_name || "Você"} (você)` : p.display_name || "Parceiro(a)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {parsed.error && (
            <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{parsed.error}</p>
          )}

          {parsed.rows.length > 0 && (
            <div className="rounded-xl border p-3 text-sm space-y-2">
              <p className="font-medium">
                {parsed.rows.length} lançamento(s) · {period}
              </p>
              <ul className="space-y-1 text-muted-foreground">
                {parsed.rows.slice(0, 4).map((row) => (
                  <li key={row.externalId} className="flex justify-between gap-3">
                    <span className="truncate">{row.description}</span>
                    <span className={row.amount < 0 ? "text-rose-500" : "text-emerald-500"}>
                      {formatCurrency(row.amount)}
                    </span>
                  </li>
                ))}
                {parsed.rows.length > 4 && <li>…</li>}
              </ul>
              {target === "card" && (
                <p className="text-xs text-muted-foreground">
                  Fatura: compras aparecem como saída. Os meses de fatura seguem o fechamento do cartão
                  {selectedCard ? ` (dia ${selectedCard.closing_day})` : ""}.
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            onClick={handleSubmit}
            disabled={!parsed.rows.length || !effectiveOwner || importRows.isPending}
            className="rounded-xl"
          >
            {importRows.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Enviar para revisão
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export const formatImportDate = (d: string) => format(parseLocalDate(d), "dd MMM", { locale: ptBR });

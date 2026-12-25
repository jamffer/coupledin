import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Check, CheckCheck, Inbox, Loader2, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout-dashboard";
import { ImportStatementDialog, formatImportDate } from "@/components/import/import-statement-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-profile";
import {
  useImportInbox,
  usePendingImports,
  type ImportItem,
  type ReviewDecision,
} from "@/hooks/use-import-inbox";
import { suggestFor, type Suggestion } from "@/lib/import/suggest";
import { confirmBlock, isFromBank } from "@/lib/import/open-finance";
import { DIVISIONS, EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/categories";
import { cn, formatCurrency } from "@/lib/utils";
import { COMBINADO_ENABLED } from "@/lib/features";
import { UnclassifiedList } from "@/components/combinado/unclassified-list";
import { toPtBrErrorMessage } from "@/lib/error-messages";

export const Route = createFileRoute("/revisar")({
  head: () => ({
    meta: [
      { title: "Revisar | CoupleDin" },
      { name: "description", content: "Revise e categorize os lançamentos importados." },
    ],
  }),
  component: RevisarPage,
});

type Draft = Omit<ReviewDecision, "id">;

function draftFrom(item: ImportItem, s: Suggestion): Draft {
  return {
    category: s.category,
    division: s.division,
    type: s.type,
    responsible_id: item.responsible_id,
  };
}

function RevisarPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { profile, partnerProfile } = useProfile();
  const { data: items = [], isLoading } = usePendingImports();
  const { confirm, ignore } = useImportInbox();

  // Alterações feitas pelo usuário em cada item; o resto vem da sugestão.
  const [edits, setEdits] = useState<Record<string, Partial<Draft>>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!authLoading && !user) navigate({ to: "/auth" });
  }, [user, authLoading, navigate]);

  const rows = useMemo(
    () =>
      items.map((item) => {
        const suggestion = suggestFor(item);
        return { item, suggestion, draft: { ...draftFrom(item, suggestion), ...edits[item.id] } };
      }),
    [items, edits],
  );

  // Remove da seleção itens que saíram da lista (confirmados pelo parceiro, por exemplo).
  useEffect(() => {
    setSelected((prev) => new Set([...prev].filter((id) => items.some((i) => i.id === id))));
  }, [items]);

  const people = [profile, partnerProfile].filter(Boolean) as { id: string; display_name: string | null }[];
  const nameOf = (id: string | null) =>
    id === profile?.id ? "Você" : people.find((p) => p.id === id)?.display_name || "Parceiro(a)";

  const update = (id: string, patch: Partial<Draft>) =>
    setEdits((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const toggle = (id: string, value: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (value) next.add(id);
      else next.delete(id);
      return next;
    });

  const confirmIds = async (ids: string[]) => {
    const chosen = rows.filter((r) => ids.includes(r.item.id));
    // Ficam de fora (o banco também recusa): compra de cartão do banco sem cartão ligado e
    // entrada no cartão (pagamento da fatura ou estorno), que só pode ser ignorada.
    const blocks = chosen.map((r) => confirmBlock(r.item, r.draft.type));
    const toLink = blocks.filter((b) => b?.linkCards).length;
    const toIgnore = blocks.filter((b) => b && !b.linkCards).length;
    const decisions = chosen
      .filter((_, i) => !blocks[i])
      .map((r) => ({ id: r.item.id, ...r.draft }));
    if (toLink > 0) {
      toast.error(`${toLink} compra(s) de cartão do banco ficaram de fora: ligue o cartão em Cartões.`);
    }
    if (toIgnore > 0) {
      toast.error(
        `${toIgnore} pagamento(s) de fatura ou estorno(s) no cartão ficaram de fora: ignore na fila.`,
      );
    }
    if (decisions.length === 0) return;
    try {
      const count = await confirm.mutateAsync(decisions);
      toast.success(`${count} lançamento(s) confirmados.`);
      setSelected(new Set());
    } catch (err) {
      toast.error(toPtBrErrorMessage(err, "Não foi possível confirmar."));
    }
  };

  const ignoreIds = async (ids: string[]) => {
    try {
      await ignore.mutateAsync(ids);
      toast.success(ids.length > 1 ? `${ids.length} itens ignorados.` : "Item ignorado.");
      setSelected(new Set());
    } catch {
      toast.error("Não foi possível ignorar.");
    }
  };

  const confidentIds = rows
    .filter(
      (r) =>
        r.suggestion.confident && !r.suggestion.ignoreReason && !confirmBlock(r.item, r.draft.type),
    )
    .map((r) => r.item.id);
  const busy = confirm.isPending || ignore.isPending;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Revisar lançamentos</h1>
            <p className="text-muted-foreground">
              Confira a categoria e de quem é cada gasto. Só o que for confirmado entra nos relatórios e no acerto.
            </p>
          </div>
          <ImportStatementDialog />
        </div>

        {COMBINADO_ENABLED && <UnclassifiedList />}

        {rows.length > 0 && (
          <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-2xl border bg-background/90 p-3 backdrop-blur">
            <span className="mr-auto text-sm text-muted-foreground">
              {rows.length} pendente(s)
              {selected.size > 0 && ` · ${selected.size} selecionado(s)`}
            </span>
            {selected.size === 0 ? (
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl gap-2"
                disabled={!confidentIds.length}
                onClick={() => setSelected(new Set(confidentIds))}
              >
                <Sparkles size={14} /> Selecionar os reconhecidos ({confidentIds.length})
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" className="rounded-xl" onClick={() => setSelected(new Set())}>
                  Limpar
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl gap-2"
                  disabled={busy}
                  onClick={() => ignoreIds([...selected])}
                >
                  <X size={14} /> Ignorar
                </Button>
                <Button size="sm" className="rounded-xl gap-2" disabled={busy} onClick={() => confirmIds([...selected])}>
                  {confirm.isPending ? <Loader2 size={14} className="animate-spin" /> : <CheckCheck size={14} />}
                  Confirmar {selected.size}
                </Button>
              </>
            )}
          </div>
        )}

        {isLoading ? (
          <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 className="animate-spin" />
          </div>
        ) : rows.length === 0 ? (
          <Card className="rounded-3xl border-dashed">
            <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
              <Inbox className="h-10 w-10 text-muted-foreground" />
              <p className="font-medium">
                {COMBINADO_ENABLED ? "Nenhuma importação pendente" : "Nada para revisar"}
              </p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Importe o extrato da conta ou a fatura do cartão (OFX ou CSV). Os lançamentos chegam aqui
                com uma sugestão de categoria para vocês confirmarem.
              </p>
            </CardContent>
          </Card>
        ) : (
          <ul className="space-y-3">
            <AnimatePresence initial={false}>
              {rows.map(({ item, suggestion, draft }) => {
                const categories = draft.type === "Entrada" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
                const blocked = confirmBlock(item, draft.type);
                const isSelected = selected.has(item.id);
                return (
                  <motion.li
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -40 }}
                  >
                    <Card className={cn("rounded-2xl transition-colors", isSelected && "border-primary")}>
                      <CardContent className="space-y-3 p-4">
                        <div className="flex items-start gap-3">
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={(v) => toggle(item.id, v === true)}
                            aria-label={`Selecionar ${item.description}`}
                            className="mt-1"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{item.description}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatImportDate(item.date)} ·{" "}
                              {item.responsible_id === profile?.id
                                ? item.target === "card" ? "Seu cartão" : "Sua conta"
                                : `${item.target === "card" ? "Cartão" : "Conta"} de ${nameOf(item.responsible_id)}`}
                              {isFromBank(item) && (
                                <Badge variant="secondary" className="ml-2 text-xs md:text-[10px]">
                                  Open Finance
                                </Badge>
                              )}
                              {!suggestion.confident && !suggestion.ignoreReason && (
                                <Badge variant="outline" className="ml-2 text-xs md:text-[10px]">confira</Badge>
                              )}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 font-semibold tabular-nums",
                              item.amount < 0 ? "text-rose-500" : "text-emerald-500",
                            )}
                          >
                            {formatCurrency(item.amount)}
                          </span>
                        </div>

                        {suggestion.ignoreReason && (
                          <p className="flex items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
                            <AlertTriangle size={14} className="shrink-0" /> {suggestion.ignoreReason}
                          </p>
                        )}

                        {/* Entrada no cartão já explica no aviso acima; aqui só o cartão a ligar. */}
                        {blocked?.linkCards && (
                          <p className="flex items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
                            <AlertTriangle size={14} className="shrink-0" />
                            <span>
                              {blocked.text}{" "}
                              <Link to="/cartoes" className="font-semibold underline">
                                Abrir Cartões
                              </Link>
                            </span>
                          </p>
                        )}
                        {blocked && !blocked.linkCards && !suggestion.ignoreReason && (
                          <p className="flex items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
                            <AlertTriangle size={14} className="shrink-0" /> {blocked.text}
                          </p>
                        )}

                        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
                          <Select
                            value={categories.includes(draft.category) ? draft.category : undefined}
                            onValueChange={(v) => update(item.id, { category: v })}
                          >
                            <SelectTrigger aria-label="Categoria"><SelectValue placeholder="Categoria" /></SelectTrigger>
                            <SelectContent>
                              {categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                            </SelectContent>
                          </Select>

                          <Select
                            value={draft.division}
                            onValueChange={(v) => update(item.id, { division: v })}
                          >
                            <SelectTrigger aria-label="Divisão"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {DIVISIONS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                            </SelectContent>
                          </Select>

                          <Select
                            value={draft.responsible_id ?? undefined}
                            onValueChange={(v) => update(item.id, { responsible_id: v })}
                          >
                            <SelectTrigger aria-label="Quem pagou"><SelectValue placeholder="Quem pagou" /></SelectTrigger>
                            <SelectContent>
                              {people.map((p) => (
                                <SelectItem key={p.id} value={p.id}>Pago por {nameOf(p.id)}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>

                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="icon"
                              className="rounded-xl"
                              disabled={busy}
                              onClick={() => ignoreIds([item.id])}
                              aria-label="Ignorar"
                              title="Ignorar (não é um gasto)"
                            >
                              <X size={16} />
                            </Button>
                            <Button
                              size="icon"
                              className="rounded-xl"
                              disabled={busy || !!blocked || !categories.includes(draft.category)}
                              onClick={() => confirmIds([item.id])}
                              aria-label="Confirmar"
                              title="Confirmar"
                            >
                              <Check size={16} />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </DashboardLayout>
  );
}

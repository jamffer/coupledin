import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ProposeInput } from "@/hooks/use-couple-plan";
import {
  addMonths,
  computePlan,
  toCents,
  type DivisionModel,
  type PlanResult,
} from "@/lib/combinado";
import { signedMoney } from "@/components/combinado/model-label";
import { parseBrazilianNumber } from "@/lib/import/parse";

// Formulário do combinado (R1, R4, R6 e decisão 6). Só monta a proposta: quem grava é o banco
// (propose_couple_plan), que confere tudo de novo. Nenhuma conta de dinheiro aqui além de
// chamar computePlan.

export type PlanFormPerson = { id: string; name: string };

type Props = {
  /** [quem criou o espaço, parceiro]: a ordem do arredondamento (R22). */
  people: [PlanFormPerson, PlanFormPerson];
  /** "YYYY-MM" no fuso de Brasília. */
  currentMonth: string;
  /** Valores do plano atual, em centavos, para começar preenchido. */
  initial?: {
    incomes: Record<string, number>;
    model: DivisionModel;
    fixed: number;
    daily: number;
    future: number;
  };
  isPending?: boolean;
  /** "YYYY-MM" de um combinado já aceito que começa depois deste mês, se houver. */
  upcomingMonth?: string | null;
  onPropose: (input: ProposeInput) => void;
};

const MODELS: { value: DivisionModel; label: string; description: string }[] = [
  {
    value: "proportional",
    label: "Proporcional à renda",
    description: "Cada um contribui conforme quanto ganha",
  },
  { value: "equal", label: "Meio a meio", description: "Cada um paga metade" },
  { value: "equal_leftover", label: "Mesma sobra", description: "Os dois ficam com o mesmo livre" },
];

const money = signedMoney;
const centsToText = (cents: number | undefined) =>
  cents == null ? "" : (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 });

/** Texto digitado → centavos. Vazio é "não informado" (nunca zero); inválido é NaN. */
function parseCents(text: string): number | null {
  if (text.trim() === "") return null;
  const value = parseBrazilianNumber(text);
  if (!Number.isFinite(value) || value < 0) return Number.NaN;
  try {
    return toCents(value);
  } catch {
    return Number.NaN;
  }
}

function monthLabel(month: string): string {
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T12:00:00Z`),
  );
}

export function PlanForm({ people, currentMonth, initial, isPending, upcomingMonth, onPropose }: Props) {
  const id = useId();
  const [creator, partner] = people;
  const [texts, setTexts] = useState<Record<string, string>>({
    [creator.id]: centsToText(initial?.incomes[creator.id]),
    [partner.id]: centsToText(initial?.incomes[partner.id]),
    fixed: centsToText(initial?.fixed),
    daily: centsToText(initial?.daily),
    future: centsToText(initial?.future),
  });
  const [model, setModel] = useState<DivisionModel>(initial?.model ?? "proportional");
  const nextMonth = addMonths(currentMonth, 1);
  const [startsMonth, setStartsMonth] = useState(nextMonth);
  const [zeroConfirmed, setZeroConfirmed] = useState<Record<string, boolean>>({});

  const fields: { key: string; label: string; confirm: string }[] = [
    { key: creator.id, label: `Renda de ${creator.name}`, confirm: `Confira a renda de ${creator.name}` },
    { key: partner.id, label: `Renda de ${partner.name}`, confirm: `Confira a renda de ${partner.name}` },
    { key: "fixed", label: "Contas fixas", confirm: "Confira o valor de Contas fixas" },
    { key: "daily", label: "Dia a dia", confirm: "Confira o valor de Dia a dia" },
    { key: "future", label: "Futuro", confirm: "Confira o valor de Futuro" },
  ];
  const values = Object.fromEntries(fields.map((f) => [f.key, parseCents(texts[f.key] ?? "")]));
  const invalid = fields.filter((f) => Number.isNaN(values[f.key]));
  const complete = fields.every((f) => values[f.key] != null) && invalid.length === 0;
  const zeroIncome = people.filter((p) => values[p.id] === 0);
  const zeroOk = zeroIncome.every((p) => zeroConfirmed[p.id]);

  const results = (() => {
    if (!complete) return null;
    const base = {
      people: [creator.id, partner.id] as [string, string],
      incomes: { [creator.id]: values[creator.id]!, [partner.id]: values[partner.id]! },
      fixed: values.fixed!,
      daily: values.daily!,
      future: values.future!,
    };
    const byModel = {} as Record<DivisionModel, PlanResult>;
    for (const m of MODELS) {
      try {
        byModel[m.value] = computePlan({ ...base, model: m.value });
      } catch {
        return null;
      }
    }
    return byModel;
  })();

  const chosen = results?.[model] ?? null;
  const nameOf = (personId: string) => (personId === creator.id ? creator.name : partner.name);
  const canPropose = !!chosen && chosen.status === "ok" && zeroOk && !isPending;

  const freeText = (result: PlanResult | undefined) =>
    result && (result.status === "ok" || result.status === "negative_free")
      ? `${creator.name} ${money(result.free[creator.id])} · ${partner.name} ${money(result.free[partner.id])}`
      : null;

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canPropose) return;
        onPropose({
          startsMonth,
          model,
          fixed: values.fixed!,
          daily: values.daily!,
          future: values.future!,
          incomes: { [creator.id]: values[creator.id]!, [partner.id]: values[partner.id]! },
        });
      }}
    >
      {[
        { legend: "Rendas do mês", group: fields.slice(0, 2) },
        { legend: "As três partes do casal", group: fields.slice(2) },
      ].map(({ legend, group }) => (
        <fieldset key={legend} className="space-y-2">
          <legend className="font-medium">{legend}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {group.map((f) => (
              <div key={f.key} className="space-y-1">
                <Label htmlFor={`${id}-${f.key}`}>{f.label}</Label>
                <Input
                  id={`${id}-${f.key}`}
                  className="min-h-11 tabular-nums"
                  inputMode="decimal"
                  placeholder="R$ 0,00"
                  value={texts[f.key] ?? ""}
                  onChange={(e) => setTexts((t) => ({ ...t, [f.key]: e.target.value }))}
                  aria-invalid={Number.isNaN(values[f.key]) || undefined}
                />
              </div>
            ))}
          </div>
        </fieldset>
      ))}

      {invalid.length > 0 && (
        <p role="alert" className="text-sm text-destructive">
          {invalid[0].confirm}: use só números, como 1.500,00.
        </p>
      )}

      {zeroIncome.map((p) => (
        <label key={p.id} className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={!!zeroConfirmed[p.id]}
            onChange={(e) => setZeroConfirmed((z) => ({ ...z, [p.id]: e.target.checked }))}
          />
          {p.name} está sem renda este mês?
        </label>
      ))}
      {zeroIncome.length > 0 && zeroOk && (
        <p className="text-sm">
          Com uma pessoa sem renda, sugerimos "Mesma sobra": os dois ficam com o mesmo livre.
        </p>
      )}

      <fieldset className="space-y-2">
        <legend className="font-medium">Como dividir</legend>
        {MODELS.map((m) => {
          const text = freeText(results?.[m.value]);
          return (
            <label
              key={m.value}
              className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 ${
                model === m.value ? "border-primary bg-primary/5" : "border-border bg-card"
              }`}
            >
              <input
                type="radio"
                name={`${id}-model`}
                className="mt-1 size-5"
                checked={model === m.value}
                onChange={() => setModel(m.value)}
              />
              <span>
                <span className="block font-medium">{m.label}</span>
                <span className="block text-sm text-muted-foreground">{m.description}</span>
                {text && <span className="block text-sm tabular-nums">Livre: {text}</span>}
              </span>
            </label>
          );
        })}
      </fieldset>

      <div aria-live="polite" className="text-sm tabular-nums">
        {chosen?.status === "ok" && <p>Livre do casal: {money(chosen.coupleFree)}</p>}
        {chosen?.status === "short" && (
          <p className="text-destructive">
            Faltam {money(chosen.missing)}: as partes passam da renda dos dois. Diminua alguma parte.
          </p>
        )}
        {chosen?.status === "negative_free" && (
          <p className="text-destructive">
            Com essa forma, {nameOf(chosen.person)} ficaria com livre negativo.
            {chosen.suggestions.length > 0 &&
              ` Tente "${MODELS.find((m) => m.value === chosen.suggestions[0])?.label}".`}
          </p>
        )}
        {chosen?.status === "no_income" && <p>Informe a renda de pelo menos uma pessoa.</p>}
      </div>

      <fieldset className="space-y-2">
        <legend className="font-medium">A partir de quando</legend>
        {[
          { value: nextMonth, label: `A partir de ${monthLabel(nextMonth)}` },
          { value: currentMonth, label: `Este mês (${monthLabel(currentMonth)})` },
        ].map((o) => (
          <label key={o.value} className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              name={`${id}-month`}
              className="size-5"
              checked={startsMonth === o.value}
              onChange={() => setStartsMonth(o.value)}
            />
            {o.label}
          </label>
        ))}
        {/* Aceitar substitui os combinados ativos que começam no mesmo mês ou depois. */}
        {upcomingMonth && startsMonth <= upcomingMonth && (
          <p role="status" className="text-sm text-amber-700 dark:text-amber-400">
            Se for aceita, esta proposta substitui o combinado já aceito a partir de{" "}
            {monthLabel(upcomingMonth)}.
          </p>
        )}
      </fieldset>

      {!complete && (
        <p className="text-sm text-muted-foreground">
          Preencham as rendas e as três partes para propor.
        </p>
      )}
      {complete && !zeroOk && (
        <p className="text-sm text-muted-foreground">Confirmem a renda zero para propor.</p>
      )}
      <Button type="submit" className="min-h-11 w-full sm:w-auto" disabled={!canPropose}>
        {isPending ? "Enviando proposta..." : "Propor ao parceiro"}
      </Button>
    </form>
  );
}

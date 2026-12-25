import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { addMonths, format, parseISO } from "date-fns";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-profile";
import { baseBillingDate, billingDateForEdit } from "@/lib/edit-billing";
import { NOTHING_CHANGED, requireRows } from "@/lib/db-result";
import { installmentAmounts } from "@/lib/installments";
import { CATEGORY_ICONS, DIVISION_ICONS, type Transaction } from "@/hooks/use-finance-store";
import { parseLocalDate, todayISO } from "@/lib/dates";
import { toPtBrErrorMessage } from "@/lib/error-messages";
import {
  COMBINADO_ERROR_CODES,
  choiceFromRow,
  choiceToColumns,
  defaultCouplePart,
  translateCombinadoError,
  type CouplePart,
  type SavedChoice,
} from "@/lib/combinado";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/categories";
import { COMBINADO_ENABLED } from "@/lib/features";
import { useCouplePlan } from "@/hooks/use-couple-plan";
import { formatAmountInput, parseAmountInput, sanitizeAmountText } from "@/lib/amount-input";


type CardOption = {
  id: string;
  name: string;
  last_four?: string | null;
  closing_day?: number | null;
};

const transactionSchema = z
  .object({
    description: z.string().min(1, "A descrição é obrigatória"),
    amount: z.number().min(0.01, "Digite um valor maior que zero."),
    notes: z.string().max(500).optional(),
    type: z.enum(["Entrada", "Débito", "Crédito"]),
    date: z.string().min(1, "A data é obrigatória"),
    category: z.string().min(1, "A categoria é obrigatória"),
    responsible: z.string().min(1, "O responsável é obrigatório"),
    division: z.string().min(1, "A divisão é obrigatória"),
    card_id: z.string().optional(),
    isInstallment: z.boolean().default(false).optional(),
    installmentsCount: z.number().int().min(1).max(24).optional(),
    isRecurring: z.boolean().default(false).optional(),
    recurrenceDay: z.number().int().min(1).max(31).optional(),
  })
  .refine(
    (data) => {
      if (data.type === "Crédito" && !data.card_id) {
        return false;
      }
      return true;
    },
    {
      message: "Selecione um cartão para compras no crédito",
      path: ["card_id"],
    },
  );

type TransactionFormValues = z.infer<typeof transactionSchema>;

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingTx: Transaction | null;
}

export function TransactionModal({ isOpen, onClose, editingTx }: TransactionModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { user } = useAuth();
  const { profile, partnerProfile } = useProfile();
  const queryClient = useQueryClient();
  const { plan } = useCouplePlan();
  // "Do casal ou seu?" (O Combinado). Fica fora do zod: só existe com a chave ligada.
  // null = item para revisar: a pessoa escolhe antes de salvar (D6). "goal" só aparece na edição.
  const [scope, setScope] = useState<SavedChoice["scope"] | null>("couple");
  const [couplePart, setCouplePart] = useState<CouplePart | null>(null); // null = padrão R7
  const [owner, setOwner] = useState<string>("");
  // Texto do campo de valor (aceita vírgula). O formulário guarda o número, como antes.
  const [amountText, setAmountText] = useState("");

  const { data: cards = [] } = useQuery({
    queryKey: ["cards"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cards").select("*");
      if (error) throw error;
      return data as CardOption[];
    },
    enabled: isOpen,
  });

  const form = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      description: "",
      notes: "",
      amount: 0,
      date: todayISO(),
      category: "Outros",
      responsible: profile?.id || "",
      division: "Conjunta 50/50",
      type: "Débito",
      card_id: undefined,
      isInstallment: false,
      installmentsCount: 1,
      isRecurring: false,
      recurrenceDay: new Date().getDate(),
    },
  });

  useEffect(() => {
    if (isOpen) {
      const saved = editingTx
        ? choiceFromRow({ part: editingTx.part ?? null, owner_id: editingTx.owner_id ?? null })
        : null;
      setScope(editingTx ? saved?.scope ?? null : "couple");
      setCouplePart(saved?.scope === "couple" ? saved.part : null);
      setOwner(saved?.scope === "personal" ? saved.owner : profile?.id || "");
      setAmountText(editingTx ? formatAmountInput(Math.abs(editingTx.amount)) : "");
      if (editingTx) {
        form.reset({
          description: editingTx.description,
          notes: editingTx.notes || "",
          amount: Math.abs(editingTx.amount),
          date: editingTx.date.slice(0, 10),
          category: editingTx.category,
          responsible: editingTx.responsible_id || profile?.id || "",
          division: editingTx.division,
          type: editingTx.type === "Entrada" ? "Entrada" : editingTx.card_id ? "Crédito" : "Débito",
          card_id: editingTx.card_id || undefined,
          isRecurring: editingTx.is_recurring || false,
          recurrenceDay: editingTx.recurrence_day || parseLocalDate(editingTx.date).getDate(),
        });
      } else {
        form.reset({
          description: "",
          notes: "",
          amount: 0,
          date: todayISO(),
          category: "Outros",
          responsible: profile?.id || "",
          division: "Conjunta 50/50",
          type: "Débito",
          card_id: undefined,
          isInstallment: false,
          installmentsCount: 1,
          isRecurring: false,
          recurrenceDay: new Date().getDate(),
        });
      }
    }
  }, [isOpen, editingTx, form, profile?.id]);

  const watchType = form.watch("type");
  // Reembolso reduz o gasto original, no mesmo lugar (R11): pergunta onde estava o gasto.
  const isRefund = watchType === "Entrada" && form.watch("category") === "Reembolso";
  const askScope = COMBINADO_ENABLED && (watchType !== "Entrada" || isRefund);
  const effectivePart: CouplePart =
    couplePart ??
    defaultCouplePart({
      isRecurring: !!form.watch("isRecurring"),
      isInstallment:
        (!!form.watch("isInstallment") && (form.watch("installmentsCount") ?? 1) > 1) ||
        (editingTx?.installment_count ?? 0) > 1,
    });
  const categoryOptions = watchType === "Entrada" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  useEffect(() => {
    // Lê o tipo atual do formulário, não o da renderização: ao abrir a edição de uma Entrada,
    // o reset acabou de trocar o tipo e a categoria (ex.: Reembolso) não pode ser apagada.
    const type = form.getValues("type");
    const options = type === "Entrada" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!options.includes(form.getValues("category"))) {
      form.setValue("category", type === "Entrada" ? "Outros ganhos" : "Outros");
    }
  }, [form, watchType]);

  async function onSubmit(values: TransactionFormValues) {
    if (!user || !profile?.couple_id) return;
    if (askScope && scope === null) {
      toast.error("Escolha onde esse lançamento entra", {
        description: "Do casal, de um de vocês ou não é gasto.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const closingDayOf = (type: string, cardId: string | null | undefined) =>
        type === "Crédito" && cardId
          ? cards.find((c) => c.id === cardId)?.closing_day ?? null
          : null;
      const next = { date: values.date, closingDay: closingDayOf(values.type, values.card_id) };
      // Na edição, a parcela mantém o mês dela (D2); no lançamento novo, vale a regra normal.
      const billing_date = editingTx
        ? billingDateForEdit(
            {
              date: editingTx.date.slice(0, 10),
              billing_date: editingTx.billing_date,
              closingDay: closingDayOf(editingTx.card_id ? "Crédito" : editingTx.type, editingTx.card_id),
            },
            next,
          )
        : baseBillingDate(next);

      const sign = values.type === "Entrada" ? 1 : -1;
      const responsibleProfile =
        values.responsible === profile.id ? profile : partnerProfile;
      const responsibleName =
        responsibleProfile?.display_name ||
        (values.responsible === profile.id ? "Você" : "Parceiro(a)");

      // Com O Combinado ligado, a escolha "Do casal ou seu?" define part, owner_id e division.
      // Reembolso usa a mesma escolha (R11). Outra entrada é neutra: na criação o banco deriva;
      // na edição, volta a neutra se estava em outra parte (ex.: deixou de ser reembolso).
      // Aporte em meta não muda (D6).
      const refundNow = values.type === "Entrada" && values.category === "Reembolso";
      const combinadoCols = !COMBINADO_ENABLED
        ? null
        : values.type === "Entrada" && !refundNow
          ? editingTx && editingTx.part !== "neutral"
            ? { part: "neutral" as const, owner_id: null, division: values.division }
            : null
          : scope === "goal" && editingTx
          ? { division: editingTx.division }
          : choiceToColumns(
              scope === "personal"
                ? { scope: "personal", owner: owner || profile.id }
                : scope === "neutral"
                  ? { scope: "neutral" }
                  : { scope: "couple", part: effectivePart },
              plan?.model,
            );
      const divisionCols = combinadoCols ?? { division: values.division };

      if (
        !editingTx &&
        values.type === "Crédito" &&
        values.isInstallment &&
        values.installmentsCount &&
        values.installmentsCount > 1
      ) {
        const count = values.installmentsCount;
        const amounts = installmentAmounts(Math.abs(values.amount), count);

        const txsToInsert = [];

        for (let i = 0; i < count; i++) {
          const currentAmount = amounts[i];
          const dateObj = parseISO(billing_date);
          const nextBillingDate = format(addMonths(dateObj, i), "yyyy-MM-dd");

          txsToInsert.push({
            description: `${values.description} (${i + 1}/${count})`,
            notes: values.notes || null,
            amount: sign * currentAmount,
            date: values.date,
            category: values.category,
            responsible: responsibleName,
            responsible_id: values.responsible,
            ...divisionCols,
            type: values.type,
            user_id: user.id,
            couple_id: profile.couple_id,
            card_id: values.card_id,
            billing_date: nextBillingDate,
          });
        }

        const { error } = await supabase.from("transactions").insert(txsToInsert);
        if (error) throw error;
        toast.success(`${count} parcelas adicionadas!`);
      } else {
        const txData = {
          description: values.description,
          notes: values.notes || null,
          amount: sign * Math.abs(values.amount),
          date: values.date,
          category: values.category,
          responsible: responsibleName,
          responsible_id: values.responsible,
          ...divisionCols,
          type: values.type,
          user_id: user.id,
          couple_id: profile.couple_id,
          card_id: values.type === "Crédito" ? values.card_id : null,
          billing_date: billing_date,
        };

        if (editingTx) {
          // A edição não mexe na recorrência nem em quem criou: o formulário não
          // mostra esses campos ao editar, então não podem ser zerados aqui.
          const { user_id: _creator, couple_id: _couple, ...changes } = txData;
          const { data: updated, error } = await supabase
            .from("transactions")
            .update(changes)
            .eq("id", editingTx.id)
            .select("id");
          if (error) throw error;
          requireRows(updated);
          toast.success("Transação atualizada!");
        } else {
          const { error } = await supabase.from("transactions").insert({
            ...txData,
            is_recurring: !!values.isRecurring,
            recurrence_rule: values.isRecurring ? "monthly" : null,
            recurrence_day: values.isRecurring ? values.recurrenceDay || 1 : null,
            recurrence_status: "active",
          });
          if (error) throw error;
          toast.success("Transação adicionada!");
        }
      }

      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["cards"] });
      queryClient.invalidateQueries({ queryKey: ["card-invoice"] });
      queryClient.invalidateQueries({ queryKey: ["combinado"] });
      onClose();
    } catch (error: unknown) {
      // Erros do Combinado ("personal needs owner"...) e "nada mudou" têm texto próprio;
      // o resto passa pelo tradutor geral da main.
      const raw = (error as { message?: unknown } | null)?.message;
      const text = typeof raw === "string" ? raw.trim() : "";
      const isCombinado =
        text === NOTHING_CHANGED || (COMBINADO_ERROR_CODES as readonly string[]).includes(text);
      const message = isCombinado
        ? translateCombinadoError(error)
        : toPtBrErrorMessage(error, "Tente novamente em instantes.");
      toast.error("Erro ao salvar transação", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  }

  // Rótulos: com a chave ligada, cor de texto secundário no lugar da opacidade (Designer 11, AA).
  const labelClass = COMBINADO_ENABLED
    ? "font-bold text-xs uppercase tracking-widest text-muted-foreground"
    : "font-bold text-xs uppercase tracking-widest opacity-60";
  // Opções grandes (alvo de 44px) só no bloco do Combinado (Designer 5).
  const optionClass =
    "flex min-h-11 flex-1 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm";

  const notesField = (
    <FormField
      control={form.control}
      name="notes"
      render={({ field }) => (
        <FormItem>
          <FormLabel className={labelClass}>Observações</FormLabel>
          <FormControl>
            <Textarea
              className="min-h-20 rounded-xl"
              placeholder="Detalhes opcionais sobre este gasto ou ganho."
              {...field}
              disabled={isSubmitting}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  const scopeBlock = askScope ? (
    <fieldset className="space-y-2 rounded-2xl border border-border p-4" disabled={isSubmitting}>
      <legend className={`px-1 ${labelClass}`}>
        {isRefund ? "De onde era o gasto devolvido?" : "Do casal ou seu?"}
      </legend>
      {isRefund && (
        <p className="text-sm text-muted-foreground">
          O reembolso desconta do gasto original, na mesma parte. Não é renda.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <label className={optionClass}>
          <input
            type="radio"
            className="size-5"
            name="combinado-scope"
            checked={scope === "couple"}
            onChange={() => setScope("couple")}
          />
          Do casal
        </label>
        <label className={optionClass}>
          <input
            type="radio"
            className="size-5"
            name="combinado-scope"
            checked={scope === "personal"}
            onChange={() => setScope("personal")}
          />
          Pessoal (sai do livre)
        </label>
        <label className={optionClass}>
          <input
            type="radio"
            className="size-5"
            name="combinado-scope"
            checked={scope === "neutral"}
            onChange={() => setScope("neutral")}
          />
          Não é gasto
        </label>
      </div>
      {scope === null ? (
        <p className="text-sm text-muted-foreground">Escolha uma opção para salvar.</p>
      ) : scope === "goal" ? (
        <p className="text-sm text-muted-foreground">Aporte em meta: continua guardado na meta.</p>
      ) : scope === "neutral" ? (
        <p className="text-sm text-muted-foreground">
          Pagamento de fatura, Pix para o par ou investimento: não entra no livre nem no acerto.
        </p>
      ) : scope === "couple" ? (
        <div className="flex flex-wrap gap-2">
          {(
            [
              { part: "fixed", label: "Conta fixa", hint: "Aluguel, luz, parcelas" },
              { part: "daily", label: "Dia a dia", hint: "Mercado, farmácia, saídas" },
            ] as const
          ).map((o) => (
            <label key={o.part} className={optionClass}>
              <input
                type="radio"
                className="size-5"
                name="combinado-part"
                aria-label={o.label}
                checked={effectivePart === o.part}
                onChange={() => setCouplePart(o.part)}
              />
              <span>
                <span className="block">{o.label}</span>
                <span className="block text-xs text-muted-foreground">{o.hint}</span>
              </span>
            </label>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {[profile, partnerProfile].filter(Boolean).map((person) => (
            <label key={person!.id} className={optionClass}>
              <input
                type="radio"
                className="size-5"
                name="combinado-owner"
                checked={(owner || profile?.id) === person!.id}
                onChange={() => setOwner(person!.id)}
              />
              {person!.display_name || (person!.id === profile?.id ? "Você" : "Parceiro(a)")}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  ) : null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      {/* Rola por dentro sempre; no celular abre como folha inferior (mobile-diagnostico, item 2). */}
      <DialogContent className="apple-card sm:max-w-[500px] max-h-[90dvh] overflow-y-auto max-sm:top-auto max-sm:bottom-0 max-sm:translate-y-0 max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-3xl max-sm:pb-0">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">
            {editingTx ? "Editar Lançamento" : "Novo Lançamento"}
          </DialogTitle>
          <DialogDescription>
            {editingTx
              ? "Altere as informações da transação."
              : "Insira os detalhes do gasto ou entrada manualmente."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={labelClass}>
                      Valor
                    </FormLabel>
                    <FormControl>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-bold">
                          R$
                        </span>
                        {/* Texto com teclado decimal: aceita vírgula e apagar não vira 0. */}
                        <Input
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          className="pl-9 rounded-xl font-bold text-2xl md:text-sm"
                          placeholder="0,00"
                          value={amountText}
                          onChange={(event) => {
                            const text = sanitizeAmountText(event.target.value);
                            setAmountText(text);
                            field.onChange(parseAmountInput(text));
                          }}
                          onBlur={field.onBlur}
                          disabled={isSubmitting}
                        />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={labelClass}>
                      Tipo
                    </FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                      disabled={isSubmitting}
                    >
                      <FormControl>
                        <SelectTrigger className="rounded-xl">
                          <SelectValue placeholder="Selecione o tipo" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="apple-card">
                        <SelectItem value="Entrada">Entrada</SelectItem>
                        <SelectItem value="Débito">Débito</SelectItem>
                        <SelectItem value="Crédito">Crédito</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {scopeBlock}

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className={labelClass}>
                    Descrição
                  </FormLabel>
                  <FormControl>
                    <Input
                      className="rounded-xl"
                      placeholder="Ex: Aluguel, Supermercado..."
                      {...field}
                      disabled={isSubmitting}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {!COMBINADO_ENABLED && notesField}

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={labelClass}>
                      Data
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        className="rounded-xl"
                        {...field}
                        disabled={isSubmitting}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={labelClass}>
                      Categoria
                    </FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                      disabled={isSubmitting}
                    >
                      <FormControl>
                        <SelectTrigger className="rounded-xl">
                          <SelectValue placeholder="Selecione a categoria" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="apple-card h-64">
                        {categoryOptions.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {cat}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {watchType === "Crédito" && (
              <div className="animate-in fade-in slide-in-from-top-1 duration-300 space-y-4">
                <FormField
                  control={form.control}
                  name="card_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className={labelClass}>
                        Cartão de Crédito
                      </FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                        disabled={isSubmitting}
                      >
                        <FormControl>
                          <SelectTrigger className="rounded-xl">
                            <SelectValue placeholder="Selecione o cartão" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className="apple-card">
                          {cards.map((card) => (
                            <SelectItem key={card.id} value={card.id}>
                              {card.name} (final {card.last_four || "0000"})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {!editingTx && (
                  <div className="p-4 bg-primary/5 rounded-2xl border border-primary/10 space-y-4">
                    <FormField
                      control={form.control}
                      name="isInstallment"
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between space-y-0">
                          <div>
                            <FormLabel className="font-bold text-sm">Compra Parcelada</FormLabel>
                            <DialogDescription className="text-xs">
                              Dividir o valor em várias faturas.
                            </DialogDescription>
                          </div>
                          <FormControl>
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                              disabled={isSubmitting}
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    {form.watch("isInstallment") && (
                      <FormField
                        control={form.control}
                        name="installmentsCount"
                        render={({ field }) => (
                          <FormItem className="animate-in fade-in zoom-in-95 duration-200">
                            <FormLabel className={labelClass}>
                              Número de Parcelas
                            </FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min="2"
                                max="24"
                                className="rounded-xl"
                                value={field.value}
                                onChange={(event) => field.onChange(Number(event.target.value))}
                                disabled={isSubmitting}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            <div className={askScope ? "grid grid-cols-1 gap-4" : "grid grid-cols-2 gap-4"}>
              <FormField
                control={form.control}
                name="responsible"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={labelClass}>
                      {askScope ? (isRefund ? "Quem recebeu" : "Quem pagou") : "Responsável"}
                    </FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                      disabled={isSubmitting}
                    >
                      <FormControl>
                        <SelectTrigger className="rounded-xl">
                          <SelectValue placeholder="Selecione..." />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="apple-card">
                        {profile && (
                          <SelectItem value={profile.id}>
                            {profile.display_name || "Você"}
                          </SelectItem>
                        )}
                        {partnerProfile && (
                          <SelectItem value={partnerProfile.id}>
                            {partnerProfile.display_name || "Parceiro(a)"}
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                    {askScope && (
                      <p className="text-xs text-muted-foreground">
                        Só entra no acerto. Não muda o livre.
                      </p>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />

              {!askScope && (
              <FormField
                control={form.control}
                name="division"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={labelClass}>
                      Divisão
                    </FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                      disabled={isSubmitting}
                    >
                      <FormControl>
                        <SelectTrigger className="rounded-xl">
                          <SelectValue placeholder="Selecione..." />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="apple-card">
                        {Object.keys(DIVISION_ICONS).map((div) => (
                          <SelectItem key={div} value={div}>
                            {div}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              )}
            </div>

            {!editingTx && (
              <div className="rounded-2xl border border-primary/10 bg-primary/5 p-4">
                <FormField
                  control={form.control}
                  name="isRecurring"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between space-y-0">
                      <div>
                        <FormLabel className="font-bold">Repetir todo mês</FormLabel>
                        <DialogDescription className="text-xs">
                          Ideal para aluguel, internet, streaming e outros gastos fixos.
                        </DialogDescription>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                {form.watch("isRecurring") && (
                  <FormField
                    control={form.control}
                    name="recurrenceDay"
                    render={({ field }) => (
                      <FormItem className="mt-4">
                        <FormLabel>Dia do lançamento mensal</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={1}
                            max={31}
                            value={field.value}
                            onChange={(event) => field.onChange(Number(event.target.value))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>
            )}

            {COMBINADO_ENABLED && notesField}

            {/* No celular o botão fica preso no rodapé da folha, visível enquanto rola. */}
            <div className="max-sm:sticky max-sm:bottom-0 max-sm:-mx-6 max-sm:bg-card max-sm:px-6 max-sm:pt-2 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] dark:max-sm:bg-[#1A1A1A]">
            <Button
              type="submit"
              className="w-full rounded-xl shadow-lg font-bold py-6 mt-4 max-sm:mt-0"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Salvando...
                </>
              ) : editingTx ? (
                "Atualizar Lançamento"
              ) : (
                "Adicionar Lançamento"
              )}
            </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

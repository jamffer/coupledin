import React, { useState, useMemo, useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { DashboardLayout } from "@/components/layout-dashboard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ArrowRightLeft,
  TrendingDown,
  TrendingUp,
  HelpCircle,
  MessageCircle,
  CheckCircle2,
  PlusCircle,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { motion, AnimatePresence } from "framer-motion";
import { cn, formatCurrency } from "@/lib/utils";
import { toast } from "sonner";
import { CATEGORY_ICONS, type Transaction } from "@/hooks/use-finance-store";
import { useCoupleTransactions } from "@/hooks/use-couple-transactions";
import { format, subMonths, startOfMonth, isSameMonth } from "date-fns";
import { ptBR } from "date-fns/locale";

import { useProfile } from "@/hooks/use-profile";
import { useSettlements } from "@/hooks/use-settlements";
import { useBudgets } from "@/hooks/use-budgets";
import { useCoupleSettings } from "@/hooks/use-couple-settings";
import { parseLocalDate } from "@/lib/dates";
import { computeSettlement, resolveIncomes, resolveSettlementShare } from "@/lib/settlement";

export const Route = createFileRoute("/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatórios | CoupleDin" },
      { name: "description", content: "Análise de gastos e fechamento do mês do casal." },
    ],
  }),
  component: RelatoriosPage,
});

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
};

const itemVariants = {
  hidden: { y: 20, opacity: 0 },
  visible: { y: 0, opacity: 1 },
};

type ReportPeriod = "Este Mês" | "Últimos 3 Meses" | "Este Ano";
type CategoryChartMode = "Gastos" | "Ganhos";
type CategoryChartPeriod = "Dia" | "Mês" | "Ano";

const CATEGORY_CHART_COLORS = [
  "#4f46e5",
  "#06b6d4",
  "#22c55e",
  "#f97316",
  "#eab308",
  "#ec4899",
  "#8b5cf6",
  "#f43f5e",
  "#14b8a6",
  "#64748b",
];

function isIncomeTransaction(transaction: Transaction) {
  return (
    transaction.type === "Entrada" || transaction.type === "INCOME" || (transaction.amount || 0) > 0
  );
}

function isExpenseTransaction(transaction: Transaction) {
  return (
    transaction.type === "Saída" ||
    transaction.type === "Débito" ||
    transaction.type === "Crédito" ||
    transaction.type === "EXPENSE" ||
    transaction.type === "expense" ||
    (transaction.amount || 0) < 0
  );
}

function isInCategoryPeriod(dateValue: string, period: CategoryChartPeriod) {
  const date = parseLocalDate(dateValue);
  const now = new Date();

  if (Number.isNaN(date.getTime())) return false;
  if (period === "Dia") return date.toDateString() === now.toDateString();
  if (period === "Mês") return isSameMonth(date, now);
  return date.getFullYear() === now.getFullYear();
}

function getComparisonCopy(
  current: number,
  previous: number,
  positiveLabel: string,
  negativeLabel: string,
) {
  const diff = current - previous;

  if (previous === 0 && current === 0) return "Sem dados para comparar ainda.";
  if (previous === 0) return "Sem mês anterior para comparar.";
  if (Math.abs(diff) < 1) return "Praticamente igual ao mês anterior.";

  const percentage = Math.abs((diff / previous) * 100).toFixed(1);
  return `${diff > 0 ? positiveLabel : negativeLabel} ${percentage}% vs mês anterior.`;
}

function ChartXAxisTick({
  x,
  y,
  payload,
}: {
  x?: number;
  y?: number;
  payload?: { value: string };
}) {
  if (x === undefined || y === undefined || !payload) return null;

  return (
    <text
      x={x}
      y={y + 16}
      textAnchor="middle"
      className="fill-slate-950 text-[12px] font-black dark:fill-white"
      style={{ filter: "drop-shadow(0 1px 2px hsl(var(--background)))" }}
    >
      {payload.value}
    </text>
  );
}

function ChartYAxisTick({
  x,
  y,
  payload,
}: {
  x?: number;
  y?: number;
  payload?: { value: number };
}) {
  if (x === undefined || y === undefined || !payload) return null;

  return (
    <text
      x={x - 8}
      y={y + 4}
      textAnchor="end"
      className="fill-slate-950 text-[12px] font-black dark:fill-white"
      style={{ filter: "drop-shadow(0 1px 2px hsl(var(--background)))" }}
    >
      {`R$${Number(payload.value) / 1000}k`}
    </text>
  );
}

function RelatoriosPage() {
  // Direto do banco: abrir Relatórios com F5 não zera mais os números.
  const { data: dbTransactions } = useCoupleTransactions();
  const transactions = useMemo(() => dbTransactions ?? [], [dbTransactions]);
  const { settings } = useCoupleSettings();
  const { user, loading: authLoading } = useAuth();
  const { profile, partnerProfile, isLoading: isProfileLoading } = useProfile();
  const navigate = useNavigate();

  const [isSettlementModalOpen, setIsSettlementModalOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<ReportPeriod>("Este Mês");
  const [categoryChartMode, setCategoryChartMode] = useState<CategoryChartMode>("Gastos");
  const [categoryChartPeriod, setCategoryChartPeriod] = useState<CategoryChartPeriod>("Mês");
  const [selectedCategory, setSelectedCategory] = useState("Todas");

  const userName = profile?.display_name || "Você";
  const partnerName = partnerProfile?.display_name || "Parceiro(a)";
  const currentMonth = format(startOfMonth(new Date()), "yyyy-MM-01");
  const { data: settlements = [], createSettlement, deleteSettlement } = useSettlements();
  const { data: budgets = [] } = useBudgets();
  const currentSettlement = settlements.find((settlement) => settlement.month === currentMonth);
  const isSettled = !!currentSettlement;

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth" });
    }
  }, [user, authLoading, navigate]);

  // Rendas e acerto vêm das configurações do casal salvas no banco (iguais para os dois),
  // e não do estado local do navegador.
  const incomes = resolveIncomes(settings, profile?.id, partnerProfile?.id);
  const incomeUser = incomes.user;
  const incomePartner = incomes.partner;
  const userShare = resolveSettlementShare(settings, profile?.id, partnerProfile?.id);
  const { totalJoint, diff, settlementAmount } = computeSettlement({
    transactions,
    month: currentMonth.slice(0, 7),
    userId: profile?.id,
    userShare: userShare ?? 0.5,
  });

  const handleSettlementConfirm = async () => {
    if (!profile?.id || !partnerProfile?.id || userShare === null) return;
    try {
      await createSettlement.mutateAsync({
        month: currentMonth,
        amount: settlementAmount,
        payer_id: diff < 0 ? profile.id : partnerProfile.id,
        receiver_id: diff < 0 ? partnerProfile.id : profile.id,
      });
      setIsSettlementModalOpen(false);
      toast.success("Acerto realizado com sucesso!");
    } catch (error) {
      toast.error("Não foi possível registrar o acerto.");
    }
  };

  const handleShareSummary = () => {
    const summary = `Resumo Financeiro\nTotal Gastos Conjuntos: ${formatCurrency(totalJoint)}\nStatus: ${isSettled ? "Tudo quite!" : (diff < 0 ? `${userName} deve transferir` : `${partnerName} deve transferir`) + " " + formatCurrency(Math.abs(settlementAmount))}`;
    navigator.clipboard.writeText(summary);
    toast.success("Resumo copiado para a área de transferência!");
  };

  const monthlyEvolutionData = useMemo(() => {
    const now = new Date();
    const monthlyBaseIncome = (incomeUser || 0) + (incomePartner || 0);

    const generateMonthlyData = (count: number) => {
      const data = [];
      for (let i = count - 1; i >= 0; i--) {
        const date = subMonths(now, i);
        const name = format(date, "MMM/yy", { locale: ptBR });

        const periodTxs = transactions.filter((t) => {
          const tDate = parseLocalDate(t.date);
          return isSameMonth(tDate, date);
        });

        const ganhosRegistrados = periodTxs
          .filter(isIncomeTransaction)
          .reduce((acc, t) => acc + Math.abs(t.amount || 0), 0);
        const gastos = periodTxs
          .filter(isExpenseTransaction)
          .reduce((acc, t) => acc + Math.abs(t.amount || 0), 0);
        const ganhos = ganhosRegistrados > 0 ? ganhosRegistrados : monthlyBaseIncome;

        data.push({ name, ganhos, gastos });
      }
      return data;
    };

    return {
      "Este Mês": generateMonthlyData(1),
      "Últimos 3 Meses": generateMonthlyData(3),
      "Este Ano": generateMonthlyData(12),
    };
  }, [transactions, incomeUser, incomePartner]);

  const hasGraphData = useMemo(() => {
    return monthlyEvolutionData[selectedPeriod].some((d) => d.gastos > 0 || d.ganhos > 0);
  }, [monthlyEvolutionData, selectedPeriod]);

  const monthlyComparison = useMemo(() => {
    const now = new Date();
    const previousMonth = subMonths(now, 1);
    const monthlyBaseIncome = (incomeUser || 0) + (incomePartner || 0);

    const summarizeMonth = (date: Date) => {
      const periodTxs = transactions.filter((t) => isSameMonth(parseLocalDate(t.date), date));
      const registeredIncome = periodTxs
        .filter(isIncomeTransaction)
        .reduce((acc, t) => acc + Math.abs(t.amount || 0), 0);
      const expenses = periodTxs
        .filter(isExpenseTransaction)
        .reduce((acc, t) => acc + Math.abs(t.amount || 0), 0);
      const investments = periodTxs
        .filter((t) => t.category === "Investimentos")
        .reduce((acc, t) => acc + Math.abs(t.amount || 0), 0);
      const income = registeredIncome > 0 ? registeredIncome : monthlyBaseIncome;

      return {
        income,
        expenses,
        savings: income - expenses,
        investments,
      };
    };

    return {
      current: summarizeMonth(now),
      previous: summarizeMonth(previousMonth),
    };
  }, [transactions, incomeUser, incomePartner]);

  const topExpenses = useMemo(() => {
    return [...transactions]
      .filter((t) => isExpenseTransaction(t) && isSameMonth(parseLocalDate(t.date), new Date()))
      .sort((a, b) => Math.abs(b.amount || 0) - Math.abs(a.amount || 0))
      .slice(0, 5);
  }, [transactions]);

  const categoryOptions = useMemo(() => {
    const periodTxs = transactions.filter((t) => isInCategoryPeriod(t.date, categoryChartPeriod));
    const modeFilter = categoryChartMode === "Gastos" ? isExpenseTransaction : isIncomeTransaction;
    return Array.from(
      new Set(
        periodTxs
          .filter(modeFilter)
          .map((t) => t.category)
          .filter(Boolean),
      ),
    ).sort();
  }, [transactions, categoryChartMode, categoryChartPeriod]);

  useEffect(() => {
    if (selectedCategory !== "Todas" && !categoryOptions.includes(selectedCategory)) {
      setSelectedCategory("Todas");
    }
  }, [categoryOptions, selectedCategory]);

  const categoryChartData = useMemo(() => {
    const modeFilter = categoryChartMode === "Gastos" ? isExpenseTransaction : isIncomeTransaction;
    const totals = transactions
      .filter((t) => isInCategoryPeriod(t.date, categoryChartPeriod))
      .filter(modeFilter)
      .filter((t) => selectedCategory === "Todas" || t.category === selectedCategory)
      .reduce<Record<string, number>>((acc, transaction) => {
        const category = transaction.category || "Sem categoria";
        acc[category] = (acc[category] || 0) + Math.abs(transaction.amount || 0);
        return acc;
      }, {});

    const total = Object.values(totals).reduce((acc, amount) => acc + amount, 0);

    return Object.entries(totals)
      .sort(([, a], [, b]) => b - a)
      .map(([name, value], index) => ({
        name,
        value,
        percentage: total > 0 ? (value / total) * 100 : 0,
        color: CATEGORY_CHART_COLORS[index % CATEGORY_CHART_COLORS.length],
      }));
  }, [transactions, categoryChartMode, categoryChartPeriod, selectedCategory]);

  const categoryChartTotal = useMemo(
    () => categoryChartData.reduce((acc, item) => acc + item.value, 0),
    [categoryChartData],
  );

  const categoryTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    const expensesOnly = transactions.filter((t) => (t.amount || 0) < 0);
    expensesOnly.forEach((t) => {
      totals[t.category] = (totals[t.category] || 0) + Math.abs(t.amount || 0);
    });
    return Object.entries(totals)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 4);
  }, [transactions]);

  const totalExpensesAmount = useMemo(() => {
    return transactions
      .filter((t) => (t.amount || 0) < 0 || t.type === "EXPENSE")
      .reduce((acc, t) => acc + Math.abs(t.amount || 0), 0);
  }, [transactions]);

  const savingsRate = useMemo(() => {
    const actualIncome = transactions
      .filter((t) => t.type === "INCOME" || (t.amount || 0) > 0)
      .reduce((acc, t) => acc + (t.amount || 0), 0);
    const baseIncome = (incomeUser || 0) + (incomePartner || 0);
    const incomeToUse = actualIncome > 0 ? actualIncome : baseIncome;

    if (incomeToUse <= 0) return 0;
    const saved = incomeToUse - totalExpensesAmount;
    return Math.max(0, (saved / incomeToUse) * 100);
  }, [totalExpensesAmount, transactions, incomeUser, incomePartner]);

  const mostExpensiveCategory = useMemo(() => {
    if (categoryTotals.length === 0) return { name: "N/A", amount: 0 };
    return { name: categoryTotals[0][0], amount: categoryTotals[0][1] };
  }, [categoryTotals]);

  return (
    <DashboardLayout>
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="space-y-8 pb-10"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <motion.div variants={itemVariants}>
            <h2 className="text-sm font-bold uppercase tracking-widest text-primary/60 mb-1">
              Análise Mensal
            </h2>
            <h1 className="text-4xl font-black tracking-tighter text-foreground">Relatórios</h1>
          </motion.div>

          <motion.div variants={itemVariants} className="flex gap-2">
            <Badge
              variant="outline"
              className="px-4 py-2 rounded-xl apple-glass border-primary/10 text-primary font-bold"
            >
              {format(new Date(), "MMMM, yyyy", { locale: ptBR })}
            </Badge>
          </motion.div>
        </div>

        {/* Section 1: Acerto de Contas */}
        <motion.div variants={itemVariants}>
          <Card className="apple-card overflow-hidden border-none shadow-2xl bg-gradient-to-br from-white to-primary/5 dark:from-[#1A1A1A] dark:to-primary/10">
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2 text-primary mb-1">
                <div
                  className={cn(
                    "p-2 rounded-xl transition-colors",
                    diff > 1
                      ? "bg-emerald-500/10 text-emerald-600"
                      : diff < -1
                        ? "bg-rose-500/10 text-rose-600"
                        : "bg-primary/10 text-primary",
                  )}
                >
                  <ArrowRightLeft size={20} />
                </div>
                <CardTitle className="text-xl">Fechamento do Mês</CardTitle>
              </div>
              <CardDescription>
                Cálculo automático baseado nas despesas conjuntas do mês.
              </CardDescription>
            </CardHeader>
            <CardContent className="-mt-4">
              <div className="apple-glass rounded-2xl p-6 md:p-8 flex flex-col md:flex-row items-center justify-between gap-8">
                <div className="flex items-center gap-6 text-center md:text-left">
                  <div className="flex -space-x-4">
                    <Avatar className="w-16 h-16 border-4 border-white shadow-lg ring-1 ring-muted/20">
                      <AvatarImage
                        src={
                          profile?.avatar_url ||
                          `https://api.dicebear.com/7.x/avataaars/svg?seed=${profile?.display_name || "user"}`
                        }
                      />
                      <AvatarFallback>{userName.substring(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div
                      className={cn(
                        "w-16 h-16 rounded-full border-4 border-white shadow-lg flex items-center justify-center relative z-10 transition-colors",
                        isSettled
                          ? "bg-emerald-500 text-white"
                          : diff > 1
                            ? "bg-emerald-500/10 text-emerald-600"
                            : diff < -1
                              ? "bg-rose-500/10 text-rose-600"
                              : "bg-primary/10 text-primary",
                      )}
                    >
                      {isSettled ? (
                        <CheckCircle2 size={24} />
                      ) : (
                        <ArrowRightLeft size={24} className={cn(diff < -1 && "rotate-180")} />
                      )}
                    </div>
                    {partnerProfile ? (
                      <Avatar className="w-16 h-16 border-4 border-white shadow-lg ring-1 ring-muted/20">
                        <AvatarImage
                          src={
                            partnerProfile.avatar_url ||
                            `https://api.dicebear.com/7.x/avataaars/svg?seed=${partnerProfile.display_name || "partner"}`
                          }
                        />
                        <AvatarFallback>{partnerName.substring(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                    ) : (
                      <div className="w-16 h-16 rounded-full border-4 border-dashed border-primary/40 bg-primary/5 flex items-center justify-center relative z-0">
                        <PlusCircle size={20} className="text-primary/40" />
                      </div>
                    )}
                  </div>
                  <div className="space-y-1">
                    {totalJoint === 0 ? (
                      <h3 className="text-xl font-bold tracking-tight">
                        Nenhum gasto conjunto este mês.
                      </h3>
                    ) : !partnerProfile ? (
                      <div className="space-y-1">
                        <h3 className="text-xl font-bold tracking-tight text-amber-600">
                          Aguardando parceiro(a)
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          Convide seu parceiro(a) nas configurações para habilitar o acerto de
                          contas automático.
                        </p>
                      </div>
                    ) : isSettled ? (
                      <h3 className="text-xl font-bold tracking-tight text-emerald-600">
                        Tudo quite! Mês resolvido.
                      </h3>
                    ) : Math.abs(diff) < 1 ? (
                      <h3 className="text-xl font-bold tracking-tight">
                        Tudo quite! Vocês estão empatados.
                      </h3>
                    ) : (
                      <>
                        <h3 className="text-xl font-bold tracking-tight">
                          {diff < 0
                            ? `${userName}, você deve transferir`
                            : `${partnerName}, deve transferir`}
                        </h3>
                        <p
                          className={cn(
                            "text-3xl font-black text-primary dark:text-white",
                            diff < 0 ? "opacity-90" : "opacity-100",
                          )}
                        >
                          {formatCurrency(settlementAmount)}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          para {diff < 0 ? partnerName : userName} para igualar os gastos conjuntos.
                        </p>
                      </>
                    )}
                  </div>
                </div>
                <div className="h-px w-full md:w-px md:h-20 bg-border/40" />
                <div className="flex flex-col items-center md:items-end gap-3">
                  <div className="text-center md:text-right">
                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                      Total Gastos Conjuntos
                    </p>
                    <p className="text-2xl font-black text-foreground">
                      {formatCurrency(totalJoint)}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="outline"
                            size="icon"
                            className="rounded-full h-10 w-10 border-emerald-100 text-emerald-600 hover:bg-emerald-50 active:scale-90 transition-all"
                            onClick={handleShareSummary}
                          >
                            <MessageCircle size={18} />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Compartilhar resumo</TooltipContent>
                      </Tooltip>
                    </TooltipProvider>

                    {!isSettled && Math.abs(diff) >= 1 && (
                      <Button
                        className="rounded-full px-6 font-bold shadow-md hover:shadow-lg active:scale-95 transition-all gap-2"
                        disabled={userShare === null}
                        onClick={() => setIsSettlementModalOpen(true)}
                      >
                        <CheckCircle2 size={16} />
                        Marcar como Resolvido
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {settlements.length > 0 && (
          <motion.div variants={itemVariants}>
            <Card className="apple-card">
              <CardHeader>
                <CardTitle>Histórico de acertos</CardTitle>
                <CardDescription>Pagamentos de fechamento registrados pelo casal.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {settlements.slice(0, 6).map((settlement) => {
                  const payer =
                    settlement.payer_id === profile?.id ? userName : partnerName;
                  const receiver =
                    settlement.receiver_id === profile?.id ? userName : partnerName;
                  return (
                    <div key={settlement.id} className="flex items-center justify-between gap-4 rounded-2xl bg-muted/40 p-4">
                      <p className="text-sm">
                        <span className="font-bold capitalize">
                          {format(parseLocalDate(settlement.month), "MMMM yyyy", { locale: ptBR })}
                        </span>
                        : {payer} transferiu {formatCurrency(Number(settlement.amount))} para {receiver}
                      </p>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => deleteSettlement.mutate(settlement.id)}
                      >
                        Desfazer
                      </Button>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </motion.div>
        )}

        {budgets.length > 0 && (
          <motion.div variants={itemVariants}>
            <Card className="apple-card">
              <CardHeader>
                <CardTitle>Orçamento por categoria</CardTitle>
                <CardDescription>Acompanhamento do planejado para este mês.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                {budgets.map((budget) => {
                  const spent = transactions
                    .filter(
                      (transaction) =>
                        transaction.category === budget.category &&
                        isExpenseTransaction(transaction) &&
                        isSameMonth(parseLocalDate(transaction.date), new Date()),
                    )
                    .reduce((total, transaction) => total + Math.abs(transaction.amount), 0);
                  const percentage = Math.min(
                    100,
                    (spent / Number(budget.monthly_limit || 1)) * 100,
                  );
                  return (
                    <div key={budget.id} className="space-y-2 rounded-2xl bg-muted/40 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-bold">{budget.category}</p>
                        <p className={cn("text-sm font-black", percentage >= 100 && "text-destructive")}>
                          {formatCurrency(spent)} / {formatCurrency(Number(budget.monthly_limit))}
                        </p>
                      </div>
                      <Progress value={percentage} className="h-2" />
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Section: Comparações */}
        <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="apple-card border-none bg-white/50 shadow-sm dark:bg-black/20">
            <CardContent className="p-5 space-y-2">
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Gastos vs mês anterior
              </p>
              <p className="text-2xl font-black text-rose-600">
                {formatCurrency(monthlyComparison.current.expenses)}
              </p>
              <p className="text-xs font-bold text-muted-foreground">
                {getComparisonCopy(
                  monthlyComparison.current.expenses,
                  monthlyComparison.previous.expenses,
                  "Aumentou",
                  "Caiu",
                )}
              </p>
            </CardContent>
          </Card>

          <Card className="apple-card border-none bg-white/50 shadow-sm dark:bg-black/20">
            <CardContent className="p-5 space-y-2">
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Economia do mês
              </p>
              <p className="text-2xl font-black text-emerald-600">
                {formatCurrency(monthlyComparison.current.savings)}
              </p>
              <p className="text-xs font-bold text-muted-foreground">
                {getComparisonCopy(
                  monthlyComparison.current.savings,
                  monthlyComparison.previous.savings,
                  "Melhorou",
                  "Reduziu",
                )}
              </p>
            </CardContent>
          </Card>

          <Card className="apple-card border-none bg-white/50 shadow-sm dark:bg-black/20">
            <CardContent className="p-5 space-y-2">
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Investimentos registrados
              </p>
              <p className="text-2xl font-black text-primary">
                {formatCurrency(monthlyComparison.current.investments)}
              </p>
              <p className="text-xs font-bold text-muted-foreground">
                {monthlyComparison.current.investments > 0 ||
                monthlyComparison.previous.investments > 0
                  ? getComparisonCopy(
                      monthlyComparison.current.investments,
                      monthlyComparison.previous.investments,
                      "Aumentou",
                      "Caiu",
                    )
                  : "Sem lançamentos de investimento neste período."}
              </p>
            </CardContent>
          </Card>
        </motion.div>

        {/* Section: Gráficos Interativos */}
        <motion.div variants={itemVariants}>
          <Card className="apple-card border-none shadow-sm overflow-hidden bg-white/50 dark:bg-black/20">
            <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-0">
              <div>
                <CardTitle className="text-xl flex items-center gap-2">
                  <TrendingUp size={20} className="text-primary" />
                  Ganhos x Gastos
                </CardTitle>
                <CardDescription>
                  Compare entradas e saídas mês a mês no período selecionado.
                </CardDescription>
              </div>
              <Tabs
                value={selectedPeriod}
                onValueChange={(val) => setSelectedPeriod(val as ReportPeriod)}
                className="w-full md:w-auto"
              >
                <TabsList className="grid grid-cols-3 apple-glass p-1 rounded-xl">
                  <TabsTrigger value="Este Mês" className="rounded-lg text-xs font-bold">
                    Mês
                  </TabsTrigger>
                  <TabsTrigger value="Últimos 3 Meses" className="rounded-lg text-xs font-bold">
                    3 Meses
                  </TabsTrigger>
                  <TabsTrigger value="Este Ano" className="rounded-lg text-xs font-bold">
                    Ano
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="h-[300px] w-full">
                {hasGraphData ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={monthlyEvolutionData[selectedPeriod]}
                      margin={{ top: 20, right: 18, left: 4, bottom: 10 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="hsl(var(--border))"
                        opacity={0.65}
                      />
                      <XAxis
                        dataKey="name"
                        axisLine={false}
                        tickLine={false}
                        stroke="hsl(var(--border))"
                        tick={<ChartXAxisTick />}
                        dy={10}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        stroke="hsl(var(--border))"
                        tick={<ChartYAxisTick />}
                        tickFormatter={(value) => `R$${Number(value) / 1000}k`}
                        width={64}
                      />
                      <Legend
                        verticalAlign="top"
                        height={32}
                        iconType="circle"
                        formatter={(value) => (
                          <span className="text-xs font-black text-foreground">{value}</span>
                        )}
                      />
                      <RechartsTooltip
                        cursor={{ fill: "hsl(var(--muted))", opacity: 0.35 }}
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="rounded-2xl border border-border bg-popover p-3 text-xs text-popover-foreground shadow-2xl">
                                <p className="font-black mb-1 text-primary">{label}</p>
                                {payload.map((item) => (
                                  <p
                                    key={String(item.dataKey)}
                                    className="flex items-center gap-2 font-bold"
                                  >
                                    <span
                                      className="h-2 w-2 rounded-full"
                                      style={{ backgroundColor: item.color }}
                                    />
                                    {item.name}: {formatCurrency(Number(item.value) || 0)}
                                  </p>
                                ))}
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar
                        name="Ganhos"
                        dataKey="ganhos"
                        fill="#10b981"
                        radius={[7, 7, 0, 0]}
                        animationDuration={1500}
                      />
                      <Bar
                        name="Gastos"
                        dataKey="gastos"
                        fill="#f43f5e"
                        radius={[7, 7, 0, 0]}
                        animationDuration={1500}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-4">
                    <div className="p-4 bg-muted rounded-full">
                      <TrendingUp size={32} className="text-muted-foreground opacity-20" />
                    </div>
                    <p className="text-sm text-muted-foreground max-w-[200px]">
                      Dados insuficientes para gerar o gráfico. Comece a registrar suas finanças
                      para ver sua evolução.
                    </p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Section: Total por Categoria */}
        <motion.div variants={itemVariants}>
          <Card className="apple-card border-none shadow-sm overflow-hidden bg-white/50 dark:bg-black/20">
            <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <CardTitle className="text-xl">
                  Total de {categoryChartMode === "Gastos" ? "gastos" : "ganhos"}
                </CardTitle>
                <CardDescription>
                  Filtre por período e categoria para ver a composição em porcentagem.
                </CardDescription>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <Select
                  value={categoryChartMode}
                  onValueChange={(value) => setCategoryChartMode(value as CategoryChartMode)}
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="apple-card">
                    <SelectItem value="Gastos">Gastos</SelectItem>
                    <SelectItem value="Ganhos">Ganhos</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={categoryChartPeriod}
                  onValueChange={(value) => setCategoryChartPeriod(value as CategoryChartPeriod)}
                >
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="apple-card">
                    <SelectItem value="Dia">Dia</SelectItem>
                    <SelectItem value="Mês">Mês</SelectItem>
                    <SelectItem value="Ano">Ano</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                  <SelectTrigger className="rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="apple-card">
                    <SelectItem value="Todas">Todas</SelectItem>
                    {categoryOptions.map((category) => (
                      <SelectItem key={category} value={category}>
                        {category}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-6 lg:grid-cols-[minmax(260px,380px),1fr] lg:items-center">
                <div className="relative h-[280px]">
                  {categoryChartData.length > 0 ? (
                    <>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={categoryChartData}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={76}
                            outerRadius={120}
                            paddingAngle={3}
                          >
                            {categoryChartData.map((entry) => (
                              <Cell
                                key={entry.name}
                                fill={entry.color}
                                stroke="hsl(var(--background))"
                                strokeWidth={3}
                              />
                            ))}
                          </Pie>
                          <RechartsTooltip
                            content={({ active, payload }) => {
                              const data = payload?.[0]?.payload as
                                | (typeof categoryChartData)[number]
                                | undefined;

                              if (!active || !data) return null;

                              return (
                                <div className="rounded-2xl border border-border bg-popover p-3 text-xs text-popover-foreground shadow-2xl">
                                  <p className="font-black text-primary">{data.name}</p>
                                  <p className="font-bold">{formatCurrency(data.value)}</p>
                                  <p className="text-muted-foreground">
                                    {data.percentage.toFixed(1)}% do total
                                  </p>
                                </div>
                              );
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                          Total
                        </span>
                        <span className="text-2xl font-black text-foreground">
                          {formatCurrency(categoryChartTotal)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center rounded-3xl border border-dashed border-border/70 text-center">
                      <HelpCircle size={28} className="mb-2 text-muted-foreground opacity-40" />
                      <p className="max-w-[220px] text-sm text-muted-foreground">
                        Nenhum lançamento encontrado para estes filtros.
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  {categoryChartData.map((item) => (
                    <div
                      key={item.name}
                      className="rounded-2xl border border-border/60 bg-background/50 p-4"
                    >
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          <p className="font-bold">{item.name}</p>
                        </div>
                        <p className="text-sm font-black">{item.percentage.toFixed(1)}%</p>
                      </div>
                      <div className="flex items-center justify-between gap-4 text-sm text-muted-foreground">
                        <span>{formatCurrency(item.value)}</span>
                        <span>
                          {categoryChartMode === "Gastos" ? "do gasto total" : "do ganho total"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Section: Métricas Inteligentes */}
        <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <Card className="apple-card border-none shadow-sm bg-gradient-to-br from-emerald-500/10 to-transparent">
            <CardContent className="p-6 flex items-center gap-4">
              <div className="p-4 bg-emerald-500/20 text-emerald-600 rounded-2xl">
                <TrendingUp size={24} />
              </div>
              <div>
                <p className="text-sm font-bold text-muted-foreground">Taxa de Poupança</p>
                <div className="flex items-baseline gap-2">
                  <h3 className="text-3xl font-black text-emerald-600">
                    {savingsRate.toFixed(1)}%
                  </h3>
                  <p className="text-xs text-muted-foreground">do rendimento</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="apple-card border-none shadow-sm bg-gradient-to-br from-rose-500/10 to-transparent">
            <CardContent className="p-6 flex items-center gap-4">
              <div className="p-4 bg-rose-500/20 text-rose-600 rounded-2xl">
                {React.createElement(CATEGORY_ICONS[mostExpensiveCategory.name] || HelpCircle, {
                  size: 24,
                })}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-muted-foreground">Mais Dispendiosa</p>
                <div className="flex justify-between items-baseline gap-2">
                  <h3 className="text-2xl font-black text-rose-600 truncate">
                    {mostExpensiveCategory.name}
                  </h3>
                </div>
                <p className="text-sm font-bold text-rose-600/80">
                  {formatCurrency(mostExpensiveCategory.amount)}
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Section 2: Resumo por Categoria */}
          <motion.div variants={itemVariants} className="lg:col-span-1 space-y-6">
            <h3 className="text-lg font-bold px-1 flex items-center gap-2">
              <TrendingDown size={20} className="text-primary" />
              Gastos por Categoria
            </h3>
            <div className="grid gap-4">
              {categoryTotals.length > 0 ? (
                categoryTotals.map(([category, amount]) => {
                  const Icon = CATEGORY_ICONS[category] || HelpCircle;
                  const percentage =
                    totalExpensesAmount > 0 ? (amount / totalExpensesAmount) * 100 : 0;

                  return (
                    <Card
                      key={category}
                      className="apple-card apple-card-hover border-none shadow-sm group"
                    >
                      <CardContent className="p-5 flex items-center gap-4">
                        <div className="p-3 bg-muted rounded-2xl text-muted-foreground group-hover:bg-primary group-hover:text-white transition-all duration-300">
                          <Icon size={20} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-end mb-1">
                            <p className="text-sm font-bold truncate">{category}</p>
                            <p className="text-sm font-black">{formatCurrency(amount)}</p>
                          </div>
                          <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${percentage}%` }}
                              transition={{ duration: 1, delay: 0.5 }}
                              className="h-full bg-primary"
                            />
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })
              ) : (
                <p className="text-sm text-muted-foreground p-4 text-center italic">
                  Ainda não há gastos registrados.
                </p>
              )}
            </div>
          </motion.div>

          {/* Section 3: Maiores Gastos */}
          <motion.div variants={itemVariants} className="lg:col-span-2">
            <Card className="apple-card apple-card-hover h-full border-2 border-primary/5 dark:border-white/5">
              <CardHeader>
                <CardTitle>Maiores gastos do mês</CardTitle>
                <CardDescription>Os 5 maiores lançamentos do mês.</CardDescription>
              </CardHeader>
              <CardContent>
                {topExpenses.length > 0 ? (
                  <div className="space-y-4">
                    {topExpenses.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between p-3 rounded-2xl hover:bg-muted/30 transition-all border border-transparent hover:border-border/40"
                      >
                        <div className="flex items-center gap-4">
                          <div className="p-3 bg-muted rounded-2xl text-muted-foreground">
                            {React.createElement(CATEGORY_ICONS[tx.category] || HelpCircle, {
                              size: 18,
                            })}
                          </div>
                          <div>
                            <p className="text-sm font-bold">{tx.description}</p>
                            <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest">
                              {tx.category} ·{" "}
                              {format(parseLocalDate(tx.date), "dd MMM", { locale: ptBR })}
                            </p>
                          </div>
                        </div>
                        <p className="text-sm font-black text-rose-600">
                          - {formatCurrency(Math.abs(tx.amount || 0))}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-muted-foreground opacity-50 py-12">
                    <p className="text-sm">Nenhuma transação registrada.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </motion.div>

      <Dialog open={isSettlementModalOpen} onOpenChange={setIsSettlementModalOpen}>
        <DialogContent className="apple-card rounded-3xl">
          <DialogHeader>
            <DialogTitle>Confirmar Acerto de Contas</DialogTitle>
            <DialogDescription>
              Isso marcará as contas como resolvidas. Certifique-se de que a transferência de{" "}
              <span className="font-bold">{formatCurrency(settlementAmount)}</span> foi feita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => setIsSettlementModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button className="rounded-full" onClick={handleSettlementConfirm}>
              Confirmar Acerto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

import * as React from "react";
import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { DashboardLayout } from "@/components/layout-dashboard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn, formatCurrency } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useState, useEffect, useMemo, useCallback } from "react";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  CreditCard,
  ArrowUpRight,
  ArrowDownRight,
  ShoppingBag,
  Coffee,
  Car,
  Home,
  ChevronDown,
  Clock,
  HelpCircle,
  AlertCircle,
  RefreshCcw,
  Receipt,
  Loader2,
} from "lucide-react";

import { PeriodPills } from "@/components/ui/period-pills";
import { SmoothLineChart } from "@/components/ui/smooth-line-chart";
import { DonutChart } from "@/components/ui/donut-chart";
import { StatTile } from "@/components/ui/stat-tile";
import { FitNumber } from "@/components/ui/fit-number";
import { FlowBarsChart } from "@/components/ui/flow-bars-chart";
import { balanceSeries, expensesByCategory } from "@/lib/home-charts";
import { motion, AnimatePresence } from "framer-motion";
import { useFinanceStore, CATEGORY_ICONS, type Transaction } from "@/hooks/use-finance-store";
import { payerOf } from "@/lib/payer";
import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-profile";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { format, parse, isSameMonth, subMonths, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useSpaceOnboardingStore, OnboardingStep } from "@/store/useSpaceOnboardingStore";
import { LoadingOverlay } from "@/components/onboarding/loading-overlay";
import { EmptyState } from "@/components/empty-state";
import { useActiveMonths } from "@/hooks/use-active-months";
import { parseLocalDate } from "@/lib/dates";
import { COMBINADO_ENABLED } from "@/lib/features";
import { PendingPlanBanner } from "@/components/combinado/pending-plan-banner";
import { HomeCombinado } from "@/components/combinado/home-combinado";
import { TransactionModal } from "@/components/transaction-modal";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: COMBINADO_ENABLED ? "Início | CoupleDin" : "Dashboard | CoupleDin" },
      { name: "description", content: "Finanças do casal em um só lugar." },
    ],
  }),
  validateSearch: (search: Record<string, unknown>) => {
    return {
      month: (search.month as string) || undefined,
      sheet: (search.sheet as string) || undefined,
    };
  },
  component: Dashboard,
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

function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<boolean>(false);
  const navigate = useNavigate();
  const search = useSearch({ from: "/" });
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const { user, loading: authLoading } = useAuth();
  const { transactions, setTransactions } = useFinanceStore();
  const { profile, partnerProfile, isLoading: isProfileLoading } = useProfile();
  const { step, message, setStep, reset: resetOnboarding } = useSpaceOnboardingStore();

  const isProcessing =
    step === OnboardingStep.MOUNTING_DASHBOARD || step === OnboardingStep.CONNECTING_REALTIME;
  const progressValue = {
    [OnboardingStep.IDLE]: 0,
    [OnboardingStep.VALIDATING]: 20,
    [OnboardingStep.CREATING_SPACE]: 40,
    [OnboardingStep.CONNECTING_REALTIME]: 60,
    [OnboardingStep.MOUNTING_DASHBOARD]: 80,
    [OnboardingStep.SUCCESS]: 100,
    [OnboardingStep.ERROR]: 0,
  }[step];

  // Estados para os painéis laterais baseados na URL
  const activeSheet = (search.sheet as "balance" | "income" | "expenses" | "credit" | null) || null;
  const setActiveSheet = (sheet: string | null) => {
    navigate({
      search: { ...search, sheet: sheet || undefined },
    });
  };

  const selectedMonth = useMemo(() => {
    if (search.month) {
      return parse(search.month, "yyyy-MM", new Date());
    }
    return startOfMonth(new Date());
  }, [search.month]);

  const setSelectedMonth = (date: Date) => {
    navigate({
      search: { ...search, month: format(date, "yyyy-MM") },
    });
  };

  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        navigate({ to: "/auth" });
      } else if (profile && !profile.couple_id) {
        navigate({ to: "/auth" });
      }
    }
  }, [user, authLoading, profile, navigate]);

  const fetchTransactions = useCallback(
    async (coupleId: string) => {
      try {
        setLoading(true);
        setError(false);

        const { data, error } = await supabase
          .from("transactions")
          .select("*, profiles!user_id(display_name, avatar_url)")
          .eq("couple_id", coupleId)
          .order("date", { ascending: false });

        if (error) throw error;

        if (data) {
          setTransactions(data as Transaction[]);
        }
      } catch (err: unknown) {
        console.error("Error fetching transactions:", err);
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    [setTransactions],
  );

  useEffect(() => {
    let subscription: ReturnType<typeof supabase.channel> | undefined;

    if (profile?.couple_id) {
      setStep(OnboardingStep.CONNECTING_REALTIME);

      const coupleId = profile.couple_id;

      // Connect to Realtime first or in parallel
      const channel = supabase.channel(`dashboard-updates-${Math.random()}`).on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "transactions",
          filter: `couple_id=eq.${coupleId}`,
        },
        () => {
          fetchTransactions(coupleId);
        },
      );

      // Subscribe and only finish loading after subscription is confirmed AND initial fetch is done
      channel.subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          setStep(OnboardingStep.MOUNTING_DASHBOARD);
          await fetchTransactions(coupleId);
          setStep(OnboardingStep.SUCCESS);

          // Reset onboarding state after a delay to clear the overlay
          setTimeout(resetOnboarding, 1000);
        }
      });

      subscription = channel;

      return () => {
        if (subscription) {
          supabase.removeChannel(subscription);
        }
      };
    } else if (profile && !profile.couple_id) {
      setLoading(false);
    }
  }, [profile?.couple_id, fetchTransactions]);

  useEffect(() => {
    if (!profile) {
      const timer = setTimeout(() => setLoading(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [profile]);

  // Meses ativos vindos do banco (apenas meses com transações reais)
  const { data: activeMonthsData, isLoading: isActiveMonthsLoading } = useActiveMonths();
  const availableMonths = useMemo(() => {
    return activeMonthsData?.map((m) => m.date) ?? [];
  }, [activeMonthsData]);

  // Filtragem de transações
  const filteredTransactions = useMemo(() => {
    if (!activeSheet) return [];

    let baseTransactions = [...transactions];

    // Para Faturas a Pagar (Crédito), não filtra por mês
    if (activeSheet === "credit") {
      return baseTransactions
        .filter((tx) => tx.type === "Crédito")
        .sort((a, b) => parseLocalDate(b.date).getTime() - parseLocalDate(a.date).getTime());
    }

    // Filtrar por tipo dependendo do card
    if (activeSheet === "income") {
      baseTransactions = baseTransactions.filter((tx) => tx.type === "Entrada");
    } else if (activeSheet === "expenses") {
      baseTransactions = baseTransactions.filter(
        (tx) => tx.type === "Débito" || tx.type === "Saída" || tx.type === "expense",
      );
    }

    // Filtrar pelo mês selecionado
    return baseTransactions
      .filter((tx) => tx && tx.date && isSameMonth(parseLocalDate(tx.date), selectedMonth))
      .sort((a, b) => parseLocalDate(b.date).getTime() - parseLocalDate(a.date).getTime());
  }, [activeSheet, transactions, selectedMonth]);

  const totals = useMemo(() => {
    const now = new Date();
    const currentMonthTxs = transactions.filter(
      (tx) => tx && tx.date && isSameMonth(parseLocalDate(tx.date), now),
    );

    const balance = transactions.reduce((acc, tx) => acc + (tx.amount || 0), 0);
    const income = currentMonthTxs
      .filter((tx) => tx?.type === "Entrada")
      .reduce((acc, tx) => acc + (tx?.amount || 0), 0);
    const expenses = currentMonthTxs
      .filter(
        (tx) =>
          tx?.type === "Débito" ||
          tx?.type === "Saída" ||
          tx?.type === "Crédito" ||
          tx?.type === "expense",
      )
      .reduce((acc, tx) => acc + Math.abs(tx?.amount || 0), 0);
    const credit = transactions
      .filter((tx) => tx?.type === "Crédito")
      .reduce((acc, tx) => acc + Math.abs(tx?.amount || 0), 0);

    return { balance, income, expenses, credit };
  }, [transactions]);

  const dashboardChartData = useMemo(() => {
    const last6Months = Array.from({ length: 6 }, (_, i) =>
      subMonths(startOfMonth(new Date()), 5 - i),
    );

    return last6Months.map((month) => {
      const monthTxs = transactions.filter(
        (tx) => tx && tx.date && isSameMonth(parseLocalDate(tx.date), month),
      );
      const entradas = monthTxs
        .filter((tx) => tx.type === "Entrada")
        .reduce((acc, tx) => acc + (tx.amount || 0), 0);
      const saidas = monthTxs
        .filter(
          (tx) =>
            tx.type === "Débito" ||
            tx.type === "Saída" ||
            tx.type === "Crédito" ||
            tx.type === "expense",
        )
        .reduce((acc, tx) => acc + Math.abs(tx.amount || 0), 0);

      return {
        name: format(month, "MMM", { locale: ptBR }),
        entradas,
        saidas,
      };
    });
  }, [transactions]);

  const hasChartData = useMemo(() => {
    return dashboardChartData.some((d) => d.entradas > 0 || d.saidas > 0);
  }, [dashboardChartData]);

  // Gráficos da tela inicial: só reorganizam os mesmos lançamentos (src/lib/home-charts.ts).
  const [balanceMonths, setBalanceMonths] = useState(6);
  const [categoryMonths, setCategoryMonths] = useState(1);
  const balancePoints = useMemo(() => balanceSeries(transactions, balanceMonths), [transactions, balanceMonths]);
  const balanceDelta =
    hasChartData && balancePoints.length > 1 ? balancePoints[balancePoints.length - 1].value - balancePoints[0].value : null;
  const flowPoints = useMemo(
    () =>
      dashboardChartData.map((d, i) => ({
        key: String(i),
        label: d.name.replace(".", ""),
        income: d.entradas,
        expense: d.saidas,
      })),
    [dashboardChartData],
  );
  const categorySlices = useMemo(() => {
    const now = new Date();
    return expensesByCategory(transactions, subMonths(startOfMonth(now), categoryMonths - 1), now);
  }, [transactions, categoryMonths]);
  const greetingLine = useMemo(() => {
    const first = (name?: string | null) => (name ? name.split(" ")[0] : "");
    const me = first(profile?.display_name);
    const partner = first(partnerProfile?.display_name);
    return me && partner ? `Olá, ${me} e ${partner}` : me ? `Olá, ${me}` : "Olá";
  }, [profile?.display_name, partnerProfile?.display_name]);

  // O Combinado (chave desligada em produção): a tela nova substitui os cartões contábeis e o
  // gráfico, e cuida dos próprios estados de carregando e erro (sem piscar a tela antiga).
  // Com a chave desligada, nada abaixo muda.
  if (COMBINADO_ENABLED) {
    return (
      <DashboardLayout>
        <LoadingOverlay isVisible={isProcessing} message={message} progressValue={progressValue} />
        <div className="space-y-8">
          <PendingPlanBanner />
          <HomeCombinado onRegister={() => setRegisterOpen(true)} />
        </div>
        <TransactionModal isOpen={registerOpen} onClose={() => setRegisterOpen(false)} editingTx={null} />
      </DashboardLayout>
    );
  }

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-8 animate-in fade-in duration-500">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Card
                key={i}
                className="h-32 apple-card flex flex-col p-6 space-y-4 border-none shadow-sm"
              >
                <div className="flex justify-between items-center">
                  <Skeleton className="w-10 h-10 rounded-lg" />
                  <Skeleton className="w-20 h-4 rounded-full" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="w-32 h-8 rounded-lg" />
                </div>
              </Card>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <Card className="lg:col-span-2 h-[450px] apple-card p-8 space-y-6 border-none shadow-sm">
              <div className="space-y-2">
                <Skeleton className="w-48 h-8 rounded-lg" />
                <Skeleton className="w-32 h-4 rounded-full" />
              </div>
              <Skeleton className="w-full h-full max-h-[300px] rounded-2xl" />
            </Card>
            <Card className="h-[450px] apple-card p-8 space-y-6 border-none shadow-sm">
              <Skeleton className="w-32 h-8 rounded-lg" />
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center gap-4">
                  <Skeleton className="w-12 h-12 rounded-2xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="w-full h-4 rounded-full" />
                    <Skeleton className="w-2/3 h-3 rounded-full" />
                  </div>
                </div>
              ))}
            </Card>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout>
        <div className="h-[70vh] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-md"
          >
            <Card className="apple-card p-8 text-center space-y-6 border-destructive/20 bg-destructive/5">
              <div className="w-16 h-16 bg-destructive/10 text-destructive rounded-full flex items-center justify-center mx-auto">
                <AlertCircle size={32} />
              </div>
              <div className="space-y-2">
                <CardTitle className="text-xl font-bold">
                  Não foi possível carregar os dados
                </CardTitle>
                <p className="text-muted-foreground">
                  Tivemos um problema de conexão ou o espaço não foi encontrado.
                </p>
              </div>
              <Button
                onClick={() => profile?.couple_id && fetchTransactions(profile.couple_id)}
                className="w-full h-12 rounded-xl font-bold gap-2 active:scale-95 transition-all"
                disabled={loading}
              >
                <RefreshCcw size={18} className={cn(loading && "animate-spin")} />
                {loading ? "Tentando conectar..." : "Tentar Novamente"}
              </Button>
            </Card>
          </motion.div>
        </div>
      </DashboardLayout>
    );
  }

  const renderTransactionItem = (tx: Transaction) => {
    const Icon = CATEGORY_ICONS[tx.category] || HelpCircle;
    const { name: responsibleName, avatarUrl: avatar } = payerOf(tx, [profile, partnerProfile]);

    return (
      <div
        key={tx.id}
        onClick={() => setSelectedTx(tx)}
        className="flex items-center justify-between group cursor-pointer p-3 rounded-2xl hover:bg-accent/50 active:scale-95 transition-all border border-transparent hover:border-border/50"
      >
        <div className="flex items-center gap-4">
          <div className="p-3 bg-muted rounded-2xl text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary transition-colors">
            <Icon size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold truncate">{tx.description}</p>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-xs md:text-[10px] text-muted-foreground">
                {tx.date ? format(parseLocalDate(tx.date), "dd MMM", { locale: ptBR }) : ""}
              </span>
              <div className="flex items-center gap-1 bg-muted/50 px-2 py-0.5 rounded-full">
                <img src={avatar} alt={responsibleName} className="w-3 h-3 rounded-full" />
                <span className="text-xs md:text-[10px] font-semibold text-muted-foreground">
                  {responsibleName}
                </span>
              </div>
            </div>
          </div>
        </div>
        <div className="text-right">
          <p
            className={cn(
              "text-sm font-bold",
              tx.type === "Entrada" ? "text-success" : "text-foreground",
            )}
          >
            {tx.type === "Entrada" ? "+" : "-"} {formatCurrency(Math.abs(tx.amount || 0))}
          </p>
          <p className="text-xs md:text-[10px] text-muted-foreground">{tx.category}</p>
        </div>
      </div>
    );
  };

  return (
    <DashboardLayout>
      <LoadingOverlay isVisible={isProcessing} message={message} progressValue={progressValue} />
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="space-y-4 md:space-y-6"
      >
        {/* O Combinado (chave desligada em produção): proposta pendente do parceiro. */}
        {COMBINADO_ENABLED && <PendingPlanBanner />}

        <motion.div variants={itemVariants} className="md:hidden">
          <p className="text-sm text-muted-foreground">{greetingLine}</p>
        </motion.div>

        {/* Saldo em destaque com a linha do saldo no fim de cada mês; ao lado, os números do mês. */}
        <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-3 [&>*]:min-w-0">
          <motion.section
            variants={itemVariants}
            aria-labelledby="saldo-titulo"
            className="surface-raised min-w-0 p-5 md:p-7 lg:col-span-2"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="saldo-titulo" className="text-eyebrow uppercase text-muted-foreground">
                Saldo total
              </h2>
              <Button
                variant="ghost"
                size="sm"
                className="-mr-2 shrink-0 text-muted-foreground"
                onClick={() => setActiveSheet("balance")}
              >
                Detalhes
              </Button>
            </div>
            <FitNumber value={formatCurrency(totals.balance)} maxRem={2.75} className="mt-1 font-bold leading-[1.05] tracking-[-0.035em]" />
            {balanceDelta !== null && (
              <p
                className={cn(
                  "mt-2 flex flex-wrap items-center gap-x-1 text-sm font-medium tabular-nums",
                  balanceDelta >= 0 ? "text-success" : "text-destructive",
                )}
              >
                {balanceDelta >= 0 ? <ArrowUpRight size={16} aria-hidden /> : <ArrowDownRight size={16} aria-hidden />}
                <span className="whitespace-nowrap">
                  {balanceDelta >= 0 ? "+" : "−"}
                  {formatCurrency(Math.abs(balanceDelta))}
                </span>
                <span className="font-normal text-muted-foreground">desde o fim de {balancePoints[0].label}</span>
              </p>
            )}
            <div className="mt-6">
              {hasChartData ? (
                <SmoothLineChart
                  label="Saldo no fim de cada mês"
                  points={balancePoints}
                  formatValue={formatCurrency}
                />
              ) : (
                <p className="flex h-28 items-center justify-center rounded-2xl bg-surface-2 px-6 text-center text-sm text-muted-foreground">
                  Registrem os primeiros lançamentos para ver a evolução do saldo.
                </p>
              )}
            </div>
            <PeriodPills
              label="Período do gráfico de saldo"
              className="mt-5"
              options={[
                { value: "3", label: "3M" },
                { value: "6", label: "6M" },
                { value: "12", label: "1A" },
              ]}
              value={String(balanceMonths)}
              onChange={(v) => setBalanceMonths(Number(v))}
            />
          </motion.section>

          <motion.div variants={itemVariants} className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-1">
            <StatTile
              icon={ArrowUpRight}
              tone="positive"
              label="Entradas do mês"
              value={formatCurrency(totals.income)}
              onClick={() => setActiveSheet("income")}
            />
            <StatTile
              icon={ArrowDownRight}
              tone="negative"
              label="Débitos do mês"
              value={formatCurrency(totals.expenses)}
              onClick={() => setActiveSheet("expenses")}
            />
            <StatTile
              icon={CreditCard}
              label="Faturas a pagar"
              hint="Todo o crédito"
              value={formatCurrency(totals.credit)}
              onClick={() => setActiveSheet("credit")}
              className="col-span-2 lg:col-span-1"
            />
          </motion.div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-5 [&>*]:min-w-0">
          {/* Entradas x Débitos dos últimos 6 meses (mesmos números do antigo "Fluxo de Caixa"). */}
          <motion.section
            variants={itemVariants}
            aria-labelledby="fluxo-titulo"
            className="surface-card p-5 md:p-6 lg:col-span-3"
          >
            <h2 id="fluxo-titulo" className="text-title">
              Entradas x Débitos
            </h2>
            <p className="text-sm text-muted-foreground">Últimos 6 meses · toque num mês</p>
            <FlowBarsChart
              className="mt-5"
              label="Entradas e débitos por mês"
              data={flowPoints}
              formatValue={formatCurrency}
              emptyText="Registrem entradas e gastos para comparar mês a mês."
            />
          </motion.section>

          {/* Gastos por categoria (mesmos tipos dos Débitos). */}
          <motion.section
            variants={itemVariants}
            aria-labelledby="categorias-titulo"
            className="surface-card p-5 md:p-6 lg:col-span-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="categorias-titulo" className="text-title">
                Gastos por categoria
              </h2>
              <PeriodPills
                label="Período dos gastos por categoria"
                options={[
                  { value: "1", label: "Mês" },
                  { value: "3", label: "3M" },
                  { value: "6", label: "6M" },
                ]}
                value={String(categoryMonths)}
                onChange={(v) => setCategoryMonths(Number(v))}
              />
            </div>
            <DonutChart
              className="mt-6"
              label={categoryMonths === 1 ? "Gastos deste mês por categoria" : `Gastos dos últimos ${categoryMonths} meses por categoria`}
              slices={categorySlices}
              formatValue={formatCurrency}
              emptyText="Nenhum gasto registrado neste período."
            />
          </motion.section>

          {/* Celular: últimos lançamentos antes dos gráficos; no computador, linha inteira abaixo deles. */}
          <motion.section
            variants={itemVariants}
            id="recent-transactions"
            aria-labelledby="recentes-titulo"
            className="surface-card p-5 md:p-6 lg:col-span-5 max-lg:order-first"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="recentes-titulo" className="text-title">
                  Lançamentos
                </h2>
                <p className="text-sm text-muted-foreground">Últimos registros do casal</p>
              </div>
              <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => navigate({ to: "/transacoes" })}>
                Ver todos
              </Button>
            </div>
            <div className="mt-4">
              {transactions.length > 0 ? (
                <ul className="-mx-2 space-y-1">
                  {transactions.slice(0, 5).map((tx) => {
                    const payer = payerOf(tx, [profile, partnerProfile]);
                    return (
                      <li key={tx.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedTx(tx)}
                          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="flex min-w-0 flex-1 items-center gap-3">
                            <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-surface-2 text-foreground">
                              {React.createElement(CATEGORY_ICONS[tx.category] || Coffee, { size: 18 })}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold">{tx.description}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {tx.date ? format(parseLocalDate(tx.date), "dd MMM", { locale: ptBR }) : ""} · {payer.name}
                              </span>
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span
                              className={cn(
                                "block whitespace-nowrap text-sm font-semibold tabular-nums",
                                tx.type === "Entrada" ? "text-success" : "text-foreground",
                              )}
                            >
                              {tx.type === "Entrada" ? "+" : "−"} {formatCurrency(Math.abs(tx.amount || 0))}
                            </span>
                            <span className="block text-xs text-muted-foreground">{tx.category}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState
                  icon={Receipt}
                  title="Nenhuma transação ainda"
                  description="Comece a registrar seus gastos para ter controle total."
                  actionLabel="Adicionar meu primeiro lançamento"
                  onAction={() => navigate({ to: "/transacoes" })}
                  className="py-8 bg-transparent border-none"
                />
              )}
            </div>
          </motion.section>
        </div>
      </motion.div>

      {/* Painel Lateral de Detalhes do Card */}
      <Sheet open={!!activeSheet} onOpenChange={(open) => !open && setActiveSheet(null)}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-md apple-card border-none bg-background/95 backdrop-blur-xl p-0 overflow-hidden flex flex-col"
        >
          <div className="p-6 pb-4 flex items-center justify-between border-b bg-muted/30">
            <SheetHeader className="text-left space-y-0.5">
              <SheetTitle className="text-xl font-black flex items-center gap-2">
                {activeSheet === "balance" && (
                  <>
                    <Wallet className="text-blue-500" /> Saldo Total
                  </>
                )}
                {activeSheet === "income" && (
                  <>
                    <ArrowUpRight className="text-emerald-500" /> Entradas
                  </>
                )}
                {activeSheet === "expenses" && (
                  <>
                    <ArrowDownRight className="text-rose-500" /> Débitos
                  </>
                )}
                {activeSheet === "credit" && (
                  <>
                    <CreditCard className="text-amber-500" /> Faturas a Pagar
                  </>
                )}
              </SheetTitle>
              <SheetDescription>
                {activeSheet === "credit"
                  ? "Todas as faturas de crédito em aberto"
                  : `Lançamentos de ${format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR })}`}
              </SheetDescription>
            </SheetHeader>

            {activeSheet !== "credit" && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full gap-2 text-xs font-bold border-muted-foreground/20 hover:bg-muted/50 active:scale-95 transition-all"
                    disabled={isActiveMonthsLoading}
                  >
                    {isActiveMonthsLoading ? (
                      <>
                        <Loader2 size={14} className="animate-spin" /> Carregando...
                      </>
                    ) : (
                      <>
                        Mês <ChevronDown size={14} />
                      </>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="apple-card w-48">
                  {availableMonths.length === 0 ? (
                    <DropdownMenuItem
                      disabled
                      className="rounded-lg text-muted-foreground italic text-xs justify-center"
                    >
                      Nenhum período com registros
                    </DropdownMenuItem>
                  ) : (
                    availableMonths.map((month) => (
                      <DropdownMenuItem
                        key={month.toISOString()}
                        onClick={() => setSelectedMonth(month)}
                        className={cn(
                          "rounded-lg cursor-pointer",
                          isSameMonth(month, selectedMonth) &&
                            "bg-primary/10 text-primary font-bold",
                        )}
                      >
                        {format(month, "MMMM yyyy", { locale: ptBR })}
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            {filteredTransactions.length > 0 ? (
              <div className="space-y-1">{filteredTransactions.map(renderTransactionItem)}</div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground space-y-4 opacity-50">
                <div className="p-6 bg-muted rounded-full">
                  <Clock size={40} />
                </div>
                <p className="text-sm font-medium">Nenhuma transação encontrada</p>
              </div>
            )}
          </div>

          <div className="p-6 border-t bg-muted/20">
            <div className="flex justify-between items-center mb-4">
              <p className="text-sm font-bold text-muted-foreground uppercase">Resumo do Período</p>
              <p className="text-lg font-black">
                {formatCurrency(
                  filteredTransactions.reduce((acc, tx) => acc + (tx.amount || 0), 0),
                )}
              </p>
            </div>
            <Button
              variant="secondary"
              className="w-full rounded-2xl font-bold active:scale-95 transition-all"
              onClick={() => setActiveSheet(null)}
            >
              Fechar Painel
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Detail Modal for Transactions */}
      <Dialog open={!!selectedTx} onOpenChange={(open: boolean) => !open && setSelectedTx(null)}>
        <DialogContent className="apple-card border-border">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Detalhes da Transação</DialogTitle>
            <DialogDescription className="sr-only">
              Visualização detalhada do gasto selecionado
            </DialogDescription>
          </DialogHeader>
          {selectedTx && (
            <div className="space-y-6 py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="p-4 bg-primary/10 rounded-2xl text-primary">
                    {React.createElement(CATEGORY_ICONS[selectedTx.category] || Coffee, {
                      size: 24,
                    })}
                  </div>
                  <div>
                    <p className="text-lg font-bold">{selectedTx.description}</p>
                    <p className="text-sm text-muted-foreground">{selectedTx.category}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p
                    className={cn(
                      "text-xl font-black",
                      selectedTx.type === "Entrada" ? "text-success" : "text-foreground",
                    )}
                  >
                    {selectedTx.type === "Entrada" ? "+" : "-"}{" "}
                    {formatCurrency(Math.abs(selectedTx.amount || 0))}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {selectedTx.date
                      ? format(parseLocalDate(selectedTx.date), "dd MMM", { locale: ptBR })
                      : ""}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="apple-interactive p-4 dark:bg-black/20">
                  <p className="text-xs md:text-[10px] uppercase font-bold text-muted-foreground mb-1">
                    Responsável
                  </p>
                  <div className="flex items-center gap-2">
                    <img
                      src={payerOf(selectedTx, [profile, partnerProfile]).avatarUrl}
                      alt={payerOf(selectedTx, [profile, partnerProfile]).name}
                      className="w-6 h-6 rounded-full"
                    />
                    <p className="font-bold">
                      {payerOf(selectedTx, [profile, partnerProfile]).name}
                    </p>
                  </div>
                </div>
                <div className="apple-interactive p-4 dark:bg-black/20">
                  <p className="text-xs md:text-[10px] uppercase font-bold text-muted-foreground mb-1">Tipo</p>
                  <p className="font-bold">{selectedTx.type}</p>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="ghost"
              className="w-full rounded-xl active:scale-95 transition-all"
              onClick={() => setSelectedTx(null)}
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

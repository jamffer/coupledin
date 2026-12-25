import { createFileRoute } from "@tanstack/react-router";
import { DashboardLayout } from "@/components/layout-dashboard";
import { NOTHING_CHANGED } from "@/lib/db-result";
import { payerOf } from "@/lib/payer";
import { billMonths, billTotal, billingMonthOf, installmentLabel, limitUsed, usagePercent } from "@/lib/card-bills";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { 
  CreditCard, 
  ChevronRight, 
  Calendar as CalendarIcon,
  ShoppingBag,
  Coffee,
  Car,
  Utensils,
  Smartphone,
  CheckCircle2,
  Clock,
  MoreVertical,
  Edit,
  Trash2,
  FastForward,
  Plus,
  Loader2
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { toast } from "sonner";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/hooks/use-auth";
import { useNavigate } from "@tanstack/react-router";
import { cn, formatCurrency } from "@/lib/utils";
import { EmptyState } from "@/components/empty-state";
import { AddCardModal } from "@/components/add-card-modal";
import { EditCardModal } from "@/components/edit-card-modal";
import { PluggyCardLinks } from "@/components/cards/pluggy-card-links";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { startOfMonth, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useProfile } from "@/hooks/use-profile";
import { useCardPayments } from "@/hooks/use-card-payments";
import { parseLocalDate } from "@/lib/dates";

export const Route = createFileRoute("/cartoes")({
  head: () => ({
    meta: [
      { title: "Cartões | CoupleDin" },
      { name: "description", content: "Gerencie seus cartões de crédito e faturas." },
    ],
  }),
  component: CartoesPage,
});

type CardInfo = {
  id: string;
  name: string;
  lastDigits: string;
  brand: string;
  color: string;
  currentBill: number;
  limitUsed: number;
  totalLimit: number;
  type: "conjunto" | "individual";
  owner?: string;
  ownerId: string;
  cardType: string;
  due_day: number;
  closing_day: number;
};

type BillItem = {
  id: string;
  date: string;
  description: string;
  amount: number;
  totalAmount?: number;
  installments?: string;
  user: string;
  category: string;
  icon: any;
};

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1
    }
  }
};

const itemVariants = {
  hidden: { y: 20, opacity: 0 },
  visible: { y: 0, opacity: 1 }
};

function CartoesPage() {
  const currentMonth = format(startOfMonth(new Date()), "yyyy-MM-01");
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [cardToEdit, setCardToEdit] = useState<any>(null);
  const [cardToDelete, setCardToDelete] = useState<CardInfo | null>(null);
  const { user, loading: authLoading } = useAuth();
  const { profile, partnerProfile } = useProfile();
  const queryClient = useQueryClient();
  const { data: cardPayments = [], payInvoice } = useCardPayments();
  const navigate = useNavigate();

  const { data: transactions = [] } = useQuery({
    queryKey: ["transactions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select("*, profiles!user_id(display_name, avatar_url)")
        .order("date", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const { data: baseCards = [], isLoading: isCardsLoading } = useQuery({
    // Chave própria: em Lançamentos e no modal, ["cards"] guarda as linhas cruas da tabela.
    queryKey: ["cards", "cartoes-page"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cards")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      return data.map(card => {
        return {
          id: card.id,
          name: card.name,
          lastDigits: card.last_four || "0000",
          brand: "Mastercard",
          color: card.color || "card-gradient-blue",
          totalLimit: Number(card.limit_amount),
          type: card.card_type === "Cartão Conjunto" ? "conjunto" as const : "individual" as const,
          owner:
            card.card_type === "Cartão Conjunto"
              ? "Casal"
              : card.owner_id === profile?.id
                ? profile?.display_name || "Você"
                : partnerProfile?.display_name || "Parceiro(a)",
          ownerId: card.owner_id,
          cardType: card.card_type,
          due_day: card.due_day,
          closing_day: card.closing_day,
        };
      });
    },
    enabled: !!user,
  });

  // Fatura do mês escolhido (estorno desconta) e limite usado (fatura atual + parcelas
  // futuras, sem faturas pagas). O mês da fatura vem do fechamento do cartão e, nas
  // parcelas seguintes, do billing_date gravado.
  const cards = useMemo(
    () =>
      baseCards.map((card) => {
        const paidMonths = new Set(
          cardPayments.filter((p) => p.card_id === card.id).map((p) => p.billing_month),
        );
        return {
          ...card,
          currentBill: billTotal(transactions, card, selectedMonth),
          limitUsed: limitUsed(transactions, card, currentMonth, paidMonths),
        };
      }),
    [baseCards, cardPayments, transactions, selectedMonth, currentMonth],
  );

  const currentBillItems = selectedCardId
    ? transactions
        .filter(tx => {
          if (tx.card_id !== selectedCardId) return false;
          const card = cards.find(c => c.id === selectedCardId);
          return billingMonthOf(tx, card?.closing_day) === selectedMonth;
        })
        .map(tx => ({
          id: tx.id,
          date: parseLocalDate(tx.date).toLocaleDateString('pt-BR'),
          description: tx.description,
          // Gasto aparece positivo; estorno aparece negativo (desconta da fatura).
          amount: -Number(tx.amount || 0),
          user: payerOf(tx, [profile, partnerProfile]).name,
          avatarUrl: payerOf(tx, [profile, partnerProfile]).avatarUrl,
          category: tx.category,
          icon: CreditCard, // Fallback
          installments: installmentLabel(tx),
        }))
    : [];

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth" });
    }
  }, [user, authLoading]);

  useEffect(() => {
    if (cards.length > 0 && !selectedCardId) {
      setSelectedCardId(cards[0].id);
    }
  }, [cards, selectedCardId]);

  const selectedCard = cards.find(c => c.id === selectedCardId);
  // const currentBillItems = selectedCardId ? (bills[selectedCardId] || []) : [];

  const usagePercentage = selectedCard ? usagePercent(selectedCard.limitUsed, selectedCard.totalLimit) : 0;
  
  // Calcular quebra de responsabilidade
  const userPays = selectedCard ? (selectedCard.type === "conjunto" ? selectedCard.currentBill / 2 : selectedCard.ownerId === profile?.id ? selectedCard.currentBill : 0) : 0;
  const partnerPays = selectedCard ? (selectedCard.type === "conjunto" ? selectedCard.currentBill / 2 : selectedCard.ownerId === partnerProfile?.id ? selectedCard.currentBill : 0) : 0;
  const currentPayment = cardPayments.find(
    (payment) =>
      payment.card_id === selectedCardId && payment.billing_month === selectedMonth,
  );

  const handlePayBill = async () => {
    if (!selectedCard) return;
    try {
      await payInvoice.mutateAsync({
        card_id: selectedCard.id,
        billing_month: selectedMonth,
        amount: selectedCard.currentBill,
      });
      toast.success("Fatura paga com sucesso!", {
        description: `O pagamento de ${formatCurrency(selectedCard.currentBill)} foi registrado.`,
      });
    } catch (error) {
      toast.error("Não foi possível registrar o pagamento.");
    }
  };

  const handleDeleteCard = async () => {
    if (!cardToDelete) return;
    const { data, error } = await supabase.from("cards").delete().eq("id", cardToDelete.id).select("id");
    if (error || !data?.length) {
      toast.error("Não foi possível excluir o cartão.", {
        description: error ? "Tente de novo em instantes." : NOTHING_CHANGED,
      });
      return;
    }
    if (selectedCardId === cardToDelete.id) setSelectedCardId(null);
    setCardToDelete(null);
    queryClient.invalidateQueries({ queryKey: ["cards"] });
    toast.success("Cartão excluído.");
  };

  const getCardColorStyle = (colorStr?: string) => {
    if (!colorStr) return { backgroundColor: '#737373' };
    if (colorStr.startsWith('#')) return { backgroundColor: colorStr };
    // Fallback de contenção de erros para dados legados (ex: card-gradient-blue)
    return { backgroundColor: '#737373' };
  };

  // Mês atual, 2 anteriores e meses futuros com compras ou parcelas.
  const availableMonths = billMonths(transactions, baseCards, currentMonth);

  return (
    <DashboardLayout>
      <TooltipProvider>
        <motion.div 
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="space-y-8"
        >
        <div className="flex justify-between items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Meus Cartões</h1>
            <p className="text-muted-foreground italic">Gerencie seus limites e faturas.</p>
          </div>
          {cards.length > 0 && (
             <AddCardModal />
          )}
        </div>

        {cards.length > 0 ? (
          <>
            {/* Visão Geral dos Cartões */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {cards.map((card) => (
                <motion.div 
                  key={card.id} 
                  variants={itemVariants}
                  whileHover={{ y: -4 }}
                  onClick={() => setSelectedCardId(card.id)}
                  className="cursor-pointer"
                >
                  <Card 
                    className={cn(
                      "relative h-64 border-none text-white shadow-xl overflow-hidden transition-all duration-300 flex flex-col justify-between p-6",
                      selectedCardId === card.id ? "ring-2 ring-primary ring-offset-4 dark:ring-offset-[#161616]" : "opacity-95 hover:opacity-100 hover:shadow-2xl"
                    )}
                    style={getCardColorStyle(card.color)}
                  >
                    <div className="absolute top-0 right-0 p-4 opacity-10">
                      <CreditCard size={140} />
                    </div>
                    
                    <div className="relative z-10 flex flex-row items-center justify-between pb-0">
                      <div className="flex flex-col">
                        <span className="text-xs md:text-[10px] font-bold uppercase tracking-widest opacity-60">
                          {card.type === "conjunto" ? "Conjunto" : `Individual - ${card.owner}`}
                        </span>
                        <h2 className="text-base font-bold leading-tight">{card.name}</h2>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="bg-white/10 px-2 py-0.5 rounded text-xs md:text-[10px] font-bold backdrop-blur-sm">
                          {card.brand}
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild onClick={(event) => event.stopPropagation()}>
                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-white hover:bg-white/20">
                              <MoreVertical size={16} />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
                            <DropdownMenuItem onClick={() => { setCardToEdit(card); setIsEditModalOpen(true); }}>
                              <Edit size={15} /> Editar cartão
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => setCardToDelete(card)}>
                              <Trash2 size={15} /> Excluir cartão
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    <div className="relative z-10 space-y-4">
                      <div className="flex flex-col gap-0">
                        <span className="text-xs md:text-[10px] uppercase font-bold opacity-60">Fatura Atual</span>
                        <h3 className="text-3xl font-bold tracking-tight">{formatCurrency(card.currentBill)}</h3>
                      </div>
                      
                      <div className="space-y-2">
                        <div className="flex justify-between items-center text-xs md:text-[9px] font-bold uppercase">
                          <span className="opacity-60">Uso do Limite</span>
                          <span>{card.totalLimit > 0 ? `${Math.round(usagePercent(card.limitUsed, card.totalLimit))}%` : "Sem limite"}</span>
                        </div>
                        <div className="h-1.5 w-full bg-white/20 rounded-full overflow-hidden">
                          <div
                            className={cn("h-full transition-all duration-500 rounded-full", usagePercent(card.limitUsed, card.totalLimit) > 80 ? "bg-rose-400" : "bg-white")}
                            style={{ width: `${usagePercent(card.limitUsed, card.totalLimit)}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex justify-between items-center pt-2">
                        <span className="text-xs font-mono tracking-widest opacity-60">⬢⬢⬢⬢ {card.lastDigits}</span>
                        {selectedCardId === card.id && (
                          <motion.div layoutId="active-indicator" className="bg-white text-black p-1 rounded-full shadow-sm">
                            <CheckCircle2 size={14} />
                          </motion.div>
                        )}
                      </div>
                    </div>
                  </Card>
                </motion.div>
              ))}
            </div>

            {/* Detalhes da Fatura Selecionada */}
            {selectedCard && (
              <motion.div variants={itemVariants}>
                <Card className="apple-card overflow-hidden">
                  <CardHeader className="border-b border-border/40 px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div 
                        className="p-2 rounded-lg text-white"
                        style={getCardColorStyle(selectedCard.color)}
                      >
                        <CreditCard size={20} />
                      </div>
                      <div>
                        <CardTitle className="text-lg font-bold">Detalhamento da Fatura</CardTitle>
                        <p className="text-xs text-muted-foreground">{selectedCard.name} ⬢ ⬢⬢⬢⬢ {selectedCard.lastDigits}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" className="rounded-full apple-interactive font-medium min-w-[180px] justify-between">
                            <div className="flex items-center gap-2">
                              <CalendarIcon size={16} className="text-muted-foreground" />
                              <span>
                                {format(parseISO(selectedMonth), "MMMM (yyyy)", { locale: ptBR })}
                              </span>
                            </div>
                            <ChevronRight size={14} className="rotate-90 opacity-50" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="apple-card w-[180px]">
                          {availableMonths.map((m) => (
                            <DropdownMenuItem key={m} onClick={() => setSelectedMonth(m)} className="capitalize">
                              {format(parseISO(m), "MMMM (yyyy)", { locale: ptBR })}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                      <Badge variant={currentPayment ? "secondary" : "outline"}>
                        {currentPayment ? "Fatura Paga" : "Em aberto"}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x border-b border-border/40">
                      <div className="p-6 flex flex-col justify-between">
                        <div>
                          <p className="text-sm font-medium text-muted-foreground mb-1">Total da Fatura</p>
                          <h3 className="text-2xl font-bold tracking-tight">{formatCurrency(selectedCard.currentBill)}</h3>
                        </div>
                        {!currentPayment && selectedCard.currentBill > 0 && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button className="mt-4 w-full rounded-xl shadow-lg shadow-primary/20 active:scale-95 transition-all font-bold">
                                Pagar Fatura
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="apple-card rounded-3xl">
                              <AlertDialogHeader>
                                <AlertDialogTitle>Confirmar Pagamento</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Deseja registrar o pagamento desta fatura no valor de <span className="font-bold text-foreground">{formatCurrency(selectedCard.currentBill)}</span>?
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel className="rounded-full">Cancelar</AlertDialogCancel>
                                <AlertDialogAction onClick={handlePayBill} className="rounded-full shadow-lg shadow-primary/20">
                                  Confirmar Pagamento
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </div>
                      <div className="p-6">
                        <p className="text-sm font-medium text-muted-foreground mb-1">{profile?.display_name || "Você"} paga</p>
                        <h3 className="text-2xl font-bold tracking-tight text-blue-600">{formatCurrency(userPays)}</h3>
                      </div>
                      <div className="p-6">
                        <p className="text-sm font-medium text-muted-foreground mb-1">{partnerProfile?.display_name || "Parceiro(a)"} paga</p>
                        <h3 className="text-2xl font-bold tracking-tight text-rose-600">{formatCurrency(partnerPays)}</h3>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/30 hover:bg-muted/30">
                            <TableHead className="w-[100px] pl-6">Data</TableHead>
                            <TableHead>Descrição</TableHead>
                            <TableHead>Categoria</TableHead>
                            <TableHead>Parcela</TableHead>
                            <TableHead>Responsável</TableHead>
                            <TableHead className="text-right pr-6">Valor</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {currentBillItems.length > 0 ? (
                            currentBillItems.map((item) => (
                              <TableRow key={item.id} className="group transition-colors">
                                <TableCell className="font-medium text-muted-foreground pl-6">{item.date}</TableCell>
                                <TableCell className="font-bold">{item.description}</TableCell>
                                <TableCell>{item.category}</TableCell>
                                <TableCell>{item.installments || '1/1'}</TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-2">
                                    {item.avatarUrl && (
                                      <img src={item.avatarUrl} alt={item.user} className="w-5 h-5 rounded-full border shadow-sm" />
                                    )}
                                    <span>{item.user}</span>
                                  </div>
                                </TableCell>
                                <TableCell className={cn("text-right font-bold pr-6", item.amount < 0 && "text-emerald-600")}>{formatCurrency(item.amount)}</TableCell>
                              </TableRow>
                            ))
                          ) : (
                            <TableRow>
                              <TableCell colSpan={6} className="py-12">
                                <EmptyState 
                                  icon={ShoppingBag}
                                  title="Nenhum lançamento nesta fatura"
                                  description="Você ainda não usou este cartão no mês selecionado."
                                  actionLabel="Ir para Transações"
                                  onAction={() =>
                                    navigate({
                                      to: "/transacoes",
                                      search: {
                                        month: format(new Date(), "yyyy-MM"),
                                        category: "all-cats",
                                        type: "all-types",
                                        responsible: "both",
                                      },
                                    })
                                  }
                                />
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}
          </>
        ) : isCardsLoading ? (
          <div className="flex justify-center items-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <EmptyState 
            icon={CreditCard}
            title="Você ainda não cadastrou nenhum cartão"
            description="Organize seus limites e faturas em um só lugar."
            actionLabel="Adicionar Cartão"
            onAction={() => {}}
          >
            <AddCardModal>
              <Button className="mt-4 apple-interactive rounded-xl px-8 shadow-lg shadow-primary/20 font-bold">
                Adicionar Cartão
              </Button>
            </AddCardModal>
          </EmptyState>
        )}
        <PluggyCardLinks />
        </motion.div>
      </TooltipProvider>

      <EditCardModal 
        card={cardToEdit} 
        open={isEditModalOpen} 
        onOpenChange={setIsEditModalOpen} 
      />
      <AlertDialog open={!!cardToDelete} onOpenChange={(open) => !open && setCardToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir cartão?</AlertDialogTitle>
            <AlertDialogDescription>
              O cartão será removido. Os lançamentos existentes permanecerão no histórico sem vínculo com ele.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteCard} className="bg-destructive text-destructive-foreground">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}

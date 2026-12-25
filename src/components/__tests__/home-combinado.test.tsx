import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HomeCombinado } from "@/components/combinado/home-combinado";
import { computeFreeNow, type Entry, type Plan } from "@/lib/combinado";

const mocks = vi.hoisted(() => ({
  me: "a",
  partner: true,
  state: { status: "ready", data: null, refetch: vi.fn() } as {
    status: string;
    data: unknown;
    refetch: () => void;
  },
}));

vi.mock("@tanstack/react-router", () => ({
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  Link: ({ to, children, search, ...rest }: { to: string; search?: unknown; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => {
    const ana = { id: "a", display_name: "Ana", couple_id: "c1" };
    const beto = { id: "b", display_name: "Beto", couple_id: "c1" };
    const profile = mocks.me === "a" ? ana : beto;
    const other = mocks.me === "a" ? beto : ana;
    return { profile, partnerProfile: mocks.partner ? other : null };
  },
}));
vi.mock("@/hooks/use-combinado", () => ({ useCombinado: () => mocks.state }));

// Exemplo da especificação: Ana 6.000, Beto 4.000, proporcional; livre 2.400 / 1.600.
const plan: Plan = {
  people: ["a", "b"],
  incomes: { a: 600_000, b: 400_000 },
  fixed: 350_000,
  daily: 150_000,
  future: 100_000,
  model: "proportional",
  activeSince: "2026-12-01",
};
const entry = (over: Partial<Entry>): Entry => ({
  id: "e",
  amount: 0,
  part: "daily",
  month: "2026-12",
  purchaseDate: "2026-12-05",
  ...over,
});

function ready(entries: Entry[], review: string[] = [], descriptions: Record<string, string> = {}) {
  const result = computeFreeNow({ plan, entries, month: "2026-12" });
  mocks.state = { status: "ready", data: { plan, result, entries, review, descriptions }, refetch: vi.fn() };
}

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

describe("HomeCombinado", () => {
  beforeEach(() => {
    // 10/12/2026 em Brasília.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-10T15:00:00Z") });
    mocks.me = "a";
    mocks.partner = true;
    ready([entry({ id: "d1", amount: 108_000 })]);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("mostra o livre de cada um e o Dia a dia normal", () => {
    render(<HomeCombinado />);
    expect(screen.getByText("Livre neste mês")).toBeInTheDocument();
    expect(screen.getByText("Livre de Ana")).toBeInTheDocument();
    expect(screen.getByText("Você")).toBeInTheDocument();
    expect(screen.getByText("Livre de Beto")).toBeInTheDocument();
    expect(screen.getByText("R$ 2.400,00")).toBeInTheDocument();
    expect(screen.getByText("de R$ 2.400,00 combinados")).toBeInTheDocument();
    expect(screen.getByText("Restam R$ 420,00")).toBeInTheDocument();
    expect(screen.getByText("R$ 1.080,00 usados de R$ 1.500,00")).toBeInTheDocument();
    expect(screen.getByText("R$ 3.500,00 previstos")).toBeInTheDocument();
    expect(screen.getByText("R$ 1.000,00 combinados")).toBeInTheDocument();
    expect(screen.getByText("Dezembro 2026")).toBeInTheDocument();
  });

  it("decisão 2: Contas fixas mostram a parcela automática do Sofá", () => {
    ready([
      entry({
        id: "s2",
        part: "fixed",
        amount: 30_000,
        payer: "a",
        purchaseDate: "2026-12-02",
        installment: { index: 2, count: 10, label: "Sofá" },
      }),
    ]);
    render(<HomeCombinado />);
    expect(screen.getByText("R$ 3.800,00 previstos")).toBeInTheDocument();
    expect(screen.getByText("R$ 3.500,00 + R$ 300,00 do Sofá (parcela 2 de 10)")).toBeInTheDocument();
  });

  it("Estado 6: estouro do Dia a dia já descontado nos dois cartões", () => {
    ready([entry({ id: "d1", amount: 170_000 })]);
    render(<HomeCombinado />);
    expect(screen.getByText("Passou R$ 200,00")).toBeInTheDocument();
    expect(
      screen.getByText(
        "R$ 1.700,00 usados de R$ 1.500,00 · Já descontado do livre (−R$ 120,00 de Ana · −R$ 80,00 de Beto)",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Inclui −R$ 120,00 do estouro do Dia a dia")).toBeInTheDocument();
    expect(screen.getByText("Inclui −R$ 80,00 do estouro do Dia a dia")).toBeInTheDocument();
    expect(screen.getByText("R$ 2.280,00")).toBeInTheDocument();
    expect(screen.getByText("R$ 1.520,00")).toBeInTheDocument();
    // R14: Contas fixas abaixo do previsto não compensam nada.
    expect(screen.queryByText(/compensado/i)).not.toBeInTheDocument();
  });

  it("Estado 5: livre negativo com sinal, selo e sem julgamento", () => {
    ready([entry({ id: "p1", part: "personal", owner: "b", amount: 180_000 })]);
    render(<HomeCombinado />);
    expect(screen.getByText("−R$ 200,00")).toBeInTheDocument();
    expect(screen.getByText("Acima do livre")).toBeInTheDocument();
    expect(screen.getByText("Passou R$ 200,00 do livre de dezembro")).toBeInTheDocument();
    // Pergunta aberta 1: sem a nota de janeiro nesta entrega.
    expect(screen.queryByText(/sai do seu livre em janeiro/)).not.toBeInTheDocument();
  });

  it("os dois parceiros veem os mesmos números (R3)", () => {
    ready([entry({ id: "d1", amount: 170_000 }), entry({ id: "p1", part: "personal", owner: "b", amount: 5_000 })]);
    const { container, unmount } = render(<HomeCombinado />);
    const asAna = container.textContent!.replace("Você", "");
    unmount();
    mocks.me = "b";
    const { container: c2 } = render(<HomeCombinado />);
    expect(c2.textContent!.replace("Você", "")).toBe(asAna);
  });

  it("chip de itens para revisar só aparece com itens", () => {
    ready([], ["x", "y"]);
    const { unmount } = render(<HomeCombinado />);
    expect(screen.getByRole("link", { name: "2 itens para revisar" })).toHaveAttribute("href", "/revisar");
    unmount();
    ready([], ["x"]);
    const { unmount: u2 } = render(<HomeCombinado />);
    expect(screen.getByRole("link", { name: "1 item para revisar" })).toBeInTheDocument();
    u2();
    ready([]);
    render(<HomeCombinado />);
    expect(screen.queryByText(/para revisar/)).not.toBeInTheDocument();
  });

  it("mês só com lançamentos sem parte pede revisão em vez de mostrar livre", () => {
    ready([], ["x1", "x2"]);
    const { unmount } = render(<HomeCombinado />);
    expect(screen.getByText("Antes de mostrar o livre, revisem 2 lançamentos de dezembro")).toBeInTheDocument();
    expect(
      screen.getByText("Escolham se cada gasto é do casal ou pessoal. Assim o livre de cada um aparece certo."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Livre neste mês")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Revisar lançamentos" })).toHaveAttribute("href", "/revisar");
    unmount();
    ready([], ["x1"]);
    render(<HomeCombinado />);
    expect(screen.getByText("Antes de mostrar o livre, revisem 1 lançamento de dezembro")).toBeInTheDocument();
  });

  it("últimos lançamentos: gasto com −, estorno com + e selo, gasto pago com meta sem sinal (R11)", () => {
    ready(
      [
        entry({ id: "d1", amount: 5_000, purchaseDate: "2026-12-02" }),
        entry({ id: "r1", amount: -2_000, purchaseDate: "2026-12-03" }),
        entry({ id: "g1", part: "goal", amount: 7_000, purchaseDate: "2026-12-04" }),
      ],
      [],
      { d1: "Padaria", r1: "Estorno mercado", g1: "Passagem" },
    );
    render(<HomeCombinado />);
    const items = within(screen.getByRole("list", { name: "Últimos lançamentos" })).getAllByRole("listitem");
    const byText = (t: string) => items.find((li) => li.textContent!.includes(t))!;
    expect(within(byText("Padaria")).getByText("−R$ 50,00")).toBeInTheDocument();
    expect(within(byText("Estorno mercado")).getByText("+R$ 20,00")).toBeInTheDocument();
    expect(within(byText("Estorno mercado")).getByText("Estorno")).toBeInTheDocument();
    expect(within(byText("Passagem")).getByText("R$ 70,00")).toBeInTheDocument();
  });

  it("De onde veio do Dia a dia: conta e lista dos gastos", async () => {
    ready(
      [entry({ id: "d1", amount: 170_000, payer: "b" }), entry({ id: "d2", amount: 10_000, purchaseDate: "2026-12-06" })],
      [],
      { d1: "Mercado", d2: "Farmácia" },
    );
    render(<HomeCombinado />);
    await userEvent.click(screen.getByRole("button", { name: /^Dia a dia/ }));
    const panel = await screen.findByRole("dialog");
    const scoped = (text: string) => expect(within(panel).getByText(text)).toBeInTheDocument();
    scoped("De onde veio o Dia a dia");
    scoped("Reservado no plano");
    scoped("R$ 1.500,00");
    scoped("Usado até agora");
    scoped("− R$ 1.800,00");
    scoped("Estouro, já descontado do livre");
    scoped("− R$ 300,00");
    scoped("Parte de Ana");
    scoped("− R$ 180,00");
    scoped("Mercado");
    scoped("Farmácia");
    scoped("Pago por Beto");
  });

  it("De onde veio das Contas fixas mostra a parcela automática", async () => {
    ready(
      [
        entry({
          id: "s2",
          part: "fixed",
          amount: 30_000,
          payer: "a",
          purchaseDate: "2026-12-02",
          installment: { index: 2, count: 10, label: "Sofá" },
        }),
      ],
      [],
      { s2: "Sofá" },
    );
    render(<HomeCombinado />);
    await userEvent.click(screen.getByRole("button", { name: /^Contas fixas/ }));
    const panel = await screen.findByRole("dialog");
    expect(within(panel).getByText("De onde vieram as Contas fixas")).toBeInTheDocument();
    expect(within(panel).getByText("Previsto no plano")).toBeInTheDocument();
    expect(within(panel).getByText("Sofá, parcela 2 de 10")).toBeInTheDocument();
    expect(within(panel).getByText("Total previsto")).toBeInTheDocument();
    expect(within(panel).getByText("R$ 3.800,00")).toBeInTheDocument();
  });

  it("De onde veio do Futuro e da faixa do mês seguinte (R9)", async () => {
    ready([entry({ id: "n1", month: "2027-01", amount: 42_000 })], [], { n1: "Tênis" });
    const { unmount } = render(<HomeCombinado />);
    await userEvent.click(screen.getByRole("button", { name: /^Futuro/ }));
    let panel = await screen.findByRole("dialog");
    expect(within(panel).getByText("De onde veio o Futuro")).toBeInTheDocument();
    expect(within(panel).getByText("Combinado no plano")).toBeInTheDocument();
    expect(within(panel).getByText("Aportado neste mês")).toBeInTheDocument();
    unmount();
    render(<HomeCombinado />);
    await userEvent.click(screen.getByRole("button", { name: "Ver compras" }));
    panel = await screen.findByRole("dialog");
    expect(within(panel).getByText("Já usados de janeiro")).toBeInTheDocument();
    expect(within(panel).getByText("Tênis")).toBeInTheDocument();
  });

  it("últimos lançamentos: até 5 do mês, mais novos primeiro, com a parte", () => {
    ready(
      [
        entry({ id: "d1", amount: 5_000, purchaseDate: "2026-12-02" }),
        entry({ id: "f1", part: "fixed", amount: 9_000, purchaseDate: "2026-12-09" }),
        entry({ id: "p1", part: "personal", owner: "b", amount: 3_000, purchaseDate: "2026-12-07" }),
        entry({ id: "old", amount: 1_000, month: "2026-11", purchaseDate: "2026-11-30" }),
      ],
      [],
      { d1: "Padaria", f1: "Luz", p1: "Livro", old: "Antigo" },
    );
    render(<HomeCombinado />);
    const list = screen.getByRole("list", { name: "Últimos lançamentos" });
    const items = within(list).getAllByRole("listitem").map((li) => li.textContent);
    expect(items).toHaveLength(3);
    expect(items[0]).toContain("Luz");
    expect(items[0]).toContain("Contas fixas");
    expect(items[1]).toContain("Livro");
    expect(items[1]).toContain("Livre · Beto");
    expect(items[2]).toContain("Padaria");
    expect(items[2]).toContain("Dia a dia");
    expect(screen.getByRole("link", { name: "Ver todos" })).toHaveAttribute("href", "/transacoes");
  });

  it("sem gastos no mês: estado vazio dos últimos lançamentos", async () => {
    const onRegister = vi.fn();
    ready([]);
    render(<HomeCombinado onRegister={onRegister} />);
    expect(screen.getByText("Nenhum gasto registrado em dezembro")).toBeInTheDocument();
    expect(
      screen.getByText("Quando vocês registrarem uma compra, ela aparece aqui e atualiza o livre na hora."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "+ Registrar primeiro gasto" }));
    expect(onRegister).toHaveBeenCalled();
  });

  it("faixa do mês seguinte aparece só com valor (R9)", () => {
    ready([entry({ id: "n1", month: "2027-01", amount: 42_000 })]);
    render(<HomeCombinado />);
    expect(screen.getByText("R$ 420,00 já usados de janeiro")).toBeInTheDocument();
    expect(
      screen.getByText("Compras no cartão com vencimento em janeiro. Não entram no livre de hoje."),
    ).toBeInTheDocument();
  });

  it("De onde veio: as linhas somam o livre do cartão (E3) e listam os gastos pessoais", async () => {
    ready(
      [
        entry({ id: "d1", amount: 170_000 }),
        entry({ id: "p1", part: "personal", owner: "a", payer: "b", amount: 104_000, purchaseDate: "2026-12-08" }),
      ],
      [],
      { p1: "Tênis" },
    );
    render(<HomeCombinado />);
    expect(screen.getByText("R$ 1.240,00")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Ver de onde veio" })[0]);
    const panel = await screen.findByRole("dialog");
    const scoped = (text: string) => expect(within(panel).getByText(text)).toBeInTheDocument();
    scoped("De onde veio o livre de Ana");
    scoped("Dezembro 2026 · Os dois veem os mesmos valores");
    scoped("Livre combinado no plano");
    scoped("R$ 2.400,00");
    scoped("Parte de Ana no estouro do Dia a dia");
    scoped("− R$ 120,00");
    scoped("Gastos pessoais de Ana em dezembro");
    scoped("− R$ 1.040,00");
    scoped("Livre agora");
    scoped("R$ 1.240,00");
    scoped("Gastos pessoais neste mês");
    scoped("Tênis");
    scoped("Pago por Beto");
    // Linhas com zero não aparecem.
    expect(within(panel).queryByText(/Contas fixas/)).not.toBeInTheDocument();
    expect(within(panel).queryByText(/Excesso trazido/)).not.toBeInTheDocument();
  });

  it("De onde veio sem gasto pessoal mostra o estado vazio", async () => {
    render(<HomeCombinado />);
    await userEvent.click(screen.getAllByRole("button", { name: "Ver de onde veio" })[1]);
    const panel = await screen.findByRole("dialog");
    expect(within(panel).getByText("De onde veio o livre de Beto")).toBeInTheDocument();
    expect(within(panel).getByText("Nenhum gasto pessoal registrado neste mês.")).toBeInTheDocument();
    // Linha dos gastos pessoais aparece mesmo com zero, com a nota da R13.
    expect(within(panel).getByText("Gastos pessoais de Beto em dezembro")).toBeInTheDocument();
    expect(within(panel).getByText("R$ 0,00")).toBeInTheDocument();
    expect(
      within(panel).getByText("Inclui parcelas e assinaturas pessoais já descontadas no dia 1."),
    ).toBeInTheDocument();
  });

  it("Estado 1: sem plano ensina e leva para /combinado", () => {
    mocks.state = { status: "no_plan", data: null, refetch: vi.fn() };
    render(<HomeCombinado />);
    expect(screen.getByText("Combinem o mês para ver o livre de cada um")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Montar nosso combinado" })).toHaveAttribute("href", "/combinado");
    expect(screen.queryByText("Aguardando seu par entrar no espaço")).not.toBeInTheDocument();
  });

  it("Estado 1, variante: par ainda não entrou, convite é a ação principal", () => {
    mocks.state = { status: "no_plan", data: null, refetch: vi.fn() };
    mocks.partner = false;
    render(<HomeCombinado />);
    expect(screen.getByText("Aguardando seu par entrar no espaço")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Assim que o convite for aceito, vocês montam o combinado juntos. Os dois veem todos os gastos.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Compartilhar convite" })).toHaveAttribute("href", "/invite");
    expect(screen.queryByRole("link", { name: "Montar nosso combinado" })).not.toBeInTheDocument();
  });

  it("Estado 2: plano sem renda não mostra livre falso", () => {
    mocks.state = { status: "no_income", data: null, refetch: vi.fn() };
    render(<HomeCombinado />);
    expect(screen.getByText("Falta pouco para liberar o livre de vocês")).toBeInTheDocument();
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
  });

  it("Estado 3: carregando com aria-busy", () => {
    mocks.state = { status: "loading", data: null, refetch: vi.fn() };
    const { container } = render(<HomeCombinado />);
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.getByText("Carregando o combinado do mês...")).toBeInTheDocument();
  });

  it("Estado 4: erro com Tentar de novo", async () => {
    const refetch = vi.fn();
    mocks.state = { status: "error", data: null, refetch };
    render(<HomeCombinado />);
    expect(screen.getByText("Não conseguimos carregar o combinado deste mês")).toBeInTheDocument();
    expect(screen.getByText("Confira sua conexão e tente de novo. Nenhum dado foi perdido.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(refetch).toHaveBeenCalled();
  });
});

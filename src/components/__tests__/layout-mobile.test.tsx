import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { DashboardLayout } from "@/components/layout-dashboard";

// 1ª entrega mobile (mobile-diagnostico.md, itens 1 e 5).
vi.mock("@tanstack/react-router", () => ({
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  Link: ({ to, children, search, activeOptions, ...rest }: Record<string, unknown> & { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useRouterState: () => "/",
  useNavigate: () => vi.fn(),
}));
vi.mock("@/lib/features", () => ({ COMBINADO_ENABLED: false }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "b" }, signOut: vi.fn() }) }));
vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({
    profile: { id: "b", display_name: "Beto", couple_id: "c1" },
    partnerProfile: { id: "a", display_name: "Ana" },
    isLoading: false,
  }),
}));
vi.mock("@/hooks/use-import-inbox", () => ({ usePendingImports: () => ({ data: [{ id: "x" }] }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: async () => ({ data: "ABC123", error: null }) },
}));
vi.mock("@/components/profile-avatar", () => ({ ProfileAvatar: () => null }));
vi.mock("@/components/transaction-modal", () => ({
  TransactionModal: ({ isOpen, editingTx }: { isOpen: boolean; editingTx: unknown }) =>
    isOpen ? <div role="dialog">Novo Lançamento {editingTx === null ? "(novo)" : ""}</div> : null,
}));

function renderLayout() {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <DashboardLayout>
        <p>conteúdo</p>
      </DashboardLayout>
    </QueryClientProvider>,
  );
}

describe("DashboardLayout no celular", () => {
  it("botão flutuante Lançar gasto abre o lançamento, não o perfil", async () => {
    renderLayout();
    const fab = screen.getByRole("button", { name: "Lançar gasto" });
    expect(fab).toHaveClass("md:hidden", "h-14", "w-14", "fixed");
    await userEvent.click(fab);
    expect(screen.getByRole("dialog")).toHaveTextContent("Novo Lançamento (novo)");
    expect(screen.queryByText("Editar Perfil")).not.toBeInTheDocument();
  });

  it("barra inferior com Início, Gastos, Cartões, Metas e Mais", () => {
    renderLayout();
    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(nav).toHaveClass("md:hidden");
    const links = within(nav).getAllByRole("link");
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Início", "/"],
      ["Gastos", "/transacoes"],
      ["Cartões", "/cartoes"],
      ["Metas", "/metas"],
    ]);
    expect(within(nav).getByRole("button", { name: /Mais/ })).toBeInTheDocument();
    for (const a of links) expect(a).toHaveClass("min-h-14");
  });

  it("Mais mostra o contador de itens para revisar", () => {
    renderLayout();
    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(within(nav).getByRole("button", { name: /Mais/ })).toHaveTextContent("1");
  });

  it("conteúdo ganha espaço para a barra inferior só no celular", () => {
    renderLayout();
    expect(screen.getByText("conteúdo").closest("main")).toHaveClass("pb-28", "md:p-8");
  });
});

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PluggyCardLinks } from "@/components/cards/pluggy-card-links";

const mocks = vi.hoisted(() => ({
  accounts: [] as Array<Record<string, any>>,
  cards: [] as Array<Record<string, any>>,
  link: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/hooks/use-pluggy-data", () => ({
  usePluggyAccounts: () => ({ data: mocks.accounts, isLoading: false, isError: false }),
  useCoupleCards: () => ({ data: mocks.cards, isLoading: false }),
  useLinkPluggyCard: () => ({ mutateAsync: mocks.link, isPending: false }),
}));

vi.mock("sonner", () => ({ toast: { success: mocks.toastSuccess, error: mocks.toastError } }));

describe("PluggyCardLinks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.accounts = [
      { id: "acc-card", type: "CREDIT", name: "Cartão Gold", number_last4: "9876", card_id: null },
      { id: "acc-bank", type: "BANK", name: "Conta", number_last4: "1234", card_id: null },
    ];
    mocks.cards = [{ id: "app-1", name: "Nubank" }];
  });
  afterEach(() => vi.unstubAllEnvs());

  it("não aparece com a chave desligada", () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "false");
    const { container } = render(<PluggyCardLinks />);
    expect(container).toBeEmptyDOMElement();
  });

  it("não aparece sem cartão do banco", () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.accounts = [mocks.accounts[1]];
    const { container } = render(<PluggyCardLinks />);
    expect(container).toBeEmptyDOMElement();
  });

  it("lista só os cartões do banco e avisa os não ligados", () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    render(<PluggyCardLinks />);
    expect(screen.getByText(/Cartão Gold/)).toBeInTheDocument();
    expect(screen.queryByText(/^Conta$/)).not.toBeInTheDocument();
    expect(screen.getByText(/não ligado/i)).toBeInTheDocument();
  });

  it("liga o cartão do banco ao cartão do app escolhido", async () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.link.mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<PluggyCardLinks />);

    await user.selectOptions(screen.getByLabelText(/cartão do app para Cartão Gold/i), "app-1");

    await waitFor(() =>
      expect(mocks.link).toHaveBeenCalledWith({ accountId: "acc-card", cardId: "app-1" }),
    );
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });

  it("mostra o erro do banco em português", async () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.link.mockRejectedValue(new Error("Cartão não encontrado."));
    const user = userEvent.setup();
    render(<PluggyCardLinks />);
    await user.selectOptions(screen.getByLabelText(/cartão do app para Cartão Gold/i), "app-1");
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith("Cartão não encontrado."));
  });
});

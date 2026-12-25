import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OpenFinanceCard } from "@/components/open-finance-card";

const ITEM_ID = "a5c763cb-0952-457b-9936-630f79c5b016";

const mocks = vi.hoisted(() => ({
  createToken: vi.fn(),
  register: vi.fn(),
  refetch: vi.fn(),
  widgetProps: undefined as undefined | Record<string, any>,
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  itemsError: false,
  refresh: vi.fn(),
  refetchAccounts: vi.fn(),
  accounts: [] as Array<Record<string, any>>,
}));

vi.mock("@/lib/pluggy/pluggy.functions", () => ({
  createPluggyConnectToken: mocks.createToken,
  registerPluggyItem: mocks.register,
  refreshPluggyData: mocks.refresh,
}));

vi.mock("@/hooks/use-pluggy-data", () => ({
  usePluggyAccounts: () => ({
    data: mocks.accounts,
    isLoading: false,
    isError: false,
    refetch: mocks.refetchAccounts,
  }),
}));

vi.mock("@/hooks/use-pluggy-items", () => ({
  usePluggyItems: () => ({
    data: mocks.itemsError
      ? undefined
      : [
          {
            id: "row-1",
            item_id: ITEM_ID,
            connector_name: "Pluggy Bank",
            status: "UPDATED",
            error_code: null,
            data_synced_at: "2026-12-25T13:05:00Z",
          },
        ],
    isLoading: false,
    isError: mocks.itemsError,
    refetch: mocks.refetch,
  }),
}));

vi.mock("react-pluggy-connect", () => ({
  PluggyConnect: (props: Record<string, any>) => {
    mocks.widgetProps = props;
    return <div data-testid="pluggy-widget" />;
  },
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

describe("OpenFinanceCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.widgetProps = undefined;
    mocks.itemsError = false;
    mocks.accounts = [];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("não aparece com a chave desligada", () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "false");
    const { container } = render(<OpenFinanceCard />);
    expect(container).toBeEmptyDOMElement();
  });

  it("pede o token ao servidor por POST e envia só o id do item no sucesso", async () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.createToken.mockResolvedValue({ accessToken: "connect-token", includeSandbox: false });
    mocks.register.mockResolvedValue({ connectorName: "Pluggy Bank", status: "UPDATED" });
    const user = userEvent.setup();

    render(<OpenFinanceCard />);
    expect(screen.getByText("Pluggy Bank")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /conectar banco/i }));

    await screen.findByTestId("pluggy-widget");
    // O servidor decide o usuário: a tela não manda clientUserId.
    expect(mocks.createToken).toHaveBeenCalledWith();
    expect(mocks.widgetProps?.connectToken).toBe("connect-token");
    // Vem do servidor, conforme o ambiente; não fica fixo em true.
    expect(mocks.widgetProps?.includeSandbox).toBe(false);

    await mocks.widgetProps?.onSuccess({ item: { id: ITEM_ID, clientUserId: "x", connector: {} } });

    expect(mocks.register).toHaveBeenCalledWith({ data: { itemId: ITEM_ID } });
    await waitFor(() => expect(mocks.refetch).toHaveBeenCalled());
    expect(mocks.toastSuccess).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId("pluggy-widget")).not.toBeInTheDocument());
  });

  it("abre o widget fora do card, direto no body, para ocupar a tela toda no celular", async () => {
    // O Card usa backdrop-filter, que prende o position:fixed do widget dentro dele.
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.createToken.mockResolvedValue({ accessToken: "connect-token", includeSandbox: false });
    const user = userEvent.setup();

    const { container } = render(<OpenFinanceCard />);
    await user.click(screen.getByRole("button", { name: /conectar banco/i }));

    const widget = await screen.findByTestId("pluggy-widget");
    expect(container).not.toContainElement(widget);
    expect(widget.closest("[data-pluggy-portal]")?.parentElement).toBe(document.body);
  });

  it("avisa quando o servidor não entrega o token", async () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.createToken.mockRejectedValue(new Error("Open Finance desligado."));
    const user = userEvent.setup();

    render(<OpenFinanceCard />);
    await user.click(screen.getByRole("button", { name: /conectar banco/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    expect(screen.queryByTestId("pluggy-widget")).not.toBeInTheDocument();
  });

  it("avisa quando a Pluggy não consegue abrir e fecha o widget", async () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.createToken.mockResolvedValue({ accessToken: "connect-token", includeSandbox: true });
    const user = userEvent.setup();

    render(<OpenFinanceCard />);
    await user.click(screen.getByRole("button", { name: /conectar banco/i }));
    await screen.findByTestId("pluggy-widget");
    expect(mocks.widgetProps?.includeSandbox).toBe(true);

    await mocks.widgetProps?.onError({ message: "x", code: "CONNECT_CONFIG_UNAVAILABLE" });
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId("pluggy-widget")).not.toBeInTheDocument());
    expect(mocks.register).not.toHaveBeenCalled();
  });

  it.each([
    ["Unauthorized: Invalid token", "Sua sessão expirou. Entre novamente."],
    ["Unauthorized: No authorization header provided", "Sua sessão expirou. Entre novamente."],
    ["Failed to fetch", "Sem conexão no momento. Tente de novo."],
    ["Load failed", "Sem conexão no momento. Tente de novo."],
    ["NetworkError when attempting to fetch resource.", "Sem conexão no momento. Tente de novo."],
    ["Something went wrong", "Não foi possível abrir a conexão com o banco."],
    [
      "O servidor está sem a chave do banco (SUPABASE_SERVICE_ROLE_KEY).",
      "O servidor está sem a chave do banco (SUPABASE_SERVICE_ROLE_KEY).",
    ],
    [
      "A chave do banco no servidor é inválida (SUPABASE_SERVICE_ROLE_KEY).",
      "A chave do banco no servidor é inválida (SUPABASE_SERVICE_ROLE_KEY).",
    ],
    [
      "A Pluggy recusou as credenciais do servidor (PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET).",
      "A Pluggy recusou as credenciais do servidor (PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET).",
    ],
    [
      "Não foi possível concluir a conexão agora. Tente de novo em instantes.",
      "Não foi possível concluir a conexão agora. Tente de novo em instantes.",
    ],
    [
      "Crie ou entre no espaço do casal antes de conectar um banco.",
      "Crie ou entre no espaço do casal antes de conectar um banco.",
    ],
  ])("ao abrir, mostra em português o erro %j", async (raw, shown) => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.createToken.mockRejectedValue(new Error(raw));
    const user = userEvent.setup();

    render(<OpenFinanceCard />);
    await user.click(screen.getByRole("button", { name: /conectar banco/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith(shown));
  });

  it("ao salvar a conexão, não mostra erro em inglês", async () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.createToken.mockResolvedValue({ accessToken: "connect-token", includeSandbox: false });
    mocks.register.mockRejectedValue(new Error("Internal Server Error"));
    const user = userEvent.setup();

    render(<OpenFinanceCard />);
    await user.click(screen.getByRole("button", { name: /conectar banco/i }));
    await screen.findByTestId("pluggy-widget");
    await mocks.widgetProps?.onSuccess({ item: { id: ITEM_ID } });

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith("Não foi possível salvar a conexão."),
    );
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it("avisa quando não consegue carregar os bancos conectados", () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.itemsError = true;

    render(<OpenFinanceCard />);

    expect(
      screen.getByText("Não foi possível carregar os bancos conectados agora."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /conectar banco/i })).toBeInTheDocument();
  });

  it("mostra as contas com saldo e o cartão com limite e vencimento", () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.accounts = [
      {
        id: "acc-1",
        item_id: ITEM_ID,
        type: "BANK",
        subtype: "CHECKING_ACCOUNT",
        name: "Conta Corrente",
        number_last4: "1234",
        balance: 1500.25,
        currency_code: "BRL",
        credit_limit: null,
        available_credit_limit: null,
        bill_due_date: null,
        owner_id: null,
      },
      {
        id: "acc-2",
        item_id: ITEM_ID,
        type: "CREDIT",
        subtype: "CREDIT_CARD",
        name: "Cartão Gold",
        number_last4: "9876",
        balance: 320.5,
        currency_code: "BRL",
        credit_limit: 5000,
        available_credit_limit: 4679.5,
        bill_due_date: "2027-01-10",
        owner_id: null,
      },
    ];

    render(<OpenFinanceCard />);

    expect(screen.getByText("Conta Corrente")).toBeInTheDocument();
    expect(screen.getByText(/1\.500,25/)).toBeInTheDocument();
    expect(screen.getByText("Cartão Gold")).toBeInTheDocument();
    expect(screen.getByText(/4\.679,50/)).toBeInTheDocument();
    expect(screen.getByText(/10\/01/)).toBeInTheDocument();
    expect(screen.queryByText(/nenhum dado é importado/i)).not.toBeInTheDocument();
  });

  it("Atualizar pede ao servidor os dados novos e recarrega a lista", async () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.refresh.mockResolvedValue({ items: 1, updated: 1, failed: 0, skipped: false });
    const user = userEvent.setup();

    render(<OpenFinanceCard />);
    await user.click(screen.getByRole("button", { name: /atualizar/i }));

    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledWith());
    await waitFor(() => expect(mocks.refetchAccounts).toHaveBeenCalled());
    expect(mocks.refetch).toHaveBeenCalled();
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });

  it("Atualizar não diz que atualizou quando um banco precisa de novo login", async () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.refresh.mockResolvedValue({
      items: 2,
      updated: 1,
      failed: 1,
      skipped: false,
      notUpdated: [{ bank: "Banco X", reason: "login" }],
    });
    const user = userEvent.setup();

    render(<OpenFinanceCard />);
    await user.click(screen.getByRole("button", { name: /atualizar/i }));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    const text = mocks.toastError.mock.calls[0][0] as string;
    expect(text).toContain("Banco X");
    expect(text).toMatch(/novo login/i);
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it("Atualizar avisa quando acabou de atualizar", async () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.refresh.mockResolvedValue({ items: 1, updated: 0, failed: 0, skipped: true });
    const user = userEvent.setup();

    render(<OpenFinanceCard />);
    await user.click(screen.getByRole("button", { name: /atualizar/i }));

    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith("Os dados já estão atualizados."),
    );
  });

  it("Atualizar mostra o erro em português", async () => {
    vi.stubEnv("VITE_ENABLE_OPEN_FINANCE", "true");
    mocks.refresh.mockRejectedValue(new Error("Failed to fetch"));
    const user = userEvent.setup();

    render(<OpenFinanceCard />);
    await user.click(screen.getByRole("button", { name: /atualizar/i }));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith("Sem conexão no momento. Tente de novo."),
    );
  });
});

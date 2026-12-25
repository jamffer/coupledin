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
}));

vi.mock("@/lib/pluggy/pluggy.functions", () => ({
  createPluggyConnectToken: mocks.createToken,
  registerPluggyItem: mocks.register,
}));

vi.mock("@/hooks/use-pluggy-items", () => ({
  usePluggyItems: () => ({
    data: mocks.itemsError
      ? undefined
      : [{ id: "row-1", connector_name: "Pluggy Bank", status: "UPDATED", error_code: null }],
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
});

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { EditCardModal } from "@/components/edit-card-modal";

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  result: { data: [{ id: "card-1" }] as unknown, error: null as unknown },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { success: mocks.toastSuccess, error: mocks.toastError } }));
vi.mock("@/integrations/supabase/client", () => {
  const terminal = () => {
    const promise = Promise.resolve(mocks.result);
    return Object.assign(promise, { select: () => Promise.resolve(mocks.result) });
  };
  return {
    supabase: {
      from: () => ({
        update: (payload: unknown) => {
          mocks.update(payload);
          return { eq: () => terminal() };
        },
      }),
    },
  };
});

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const card = (totalLimit: number) => ({
  id: "card-1",
  name: "Nubank",
  totalLimit,
  closing_day: 5,
  due_day: 10,
  lastDigits: "1234",
  color: "#203F9A",
});

function renderModal(totalLimit: number) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <EditCardModal card={card(totalLimit)} open onOpenChange={vi.fn()} />
    </QueryClientProvider>,
  );
}

describe("EditCardModal", () => {
  beforeEach(() => {
    mocks.update.mockReset();
    mocks.toastSuccess.mockReset();
    mocks.toastError.mockReset();
    mocks.result = { data: [{ id: "card-1" }], error: null };
  });

  it("abre com o limite em reais e salva o mesmo valor (R$ 5.000 não vira R$ 50)", async () => {
    renderModal(5000);
    expect(await screen.findByDisplayValue(/5\.000,00/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /salvar/i }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    expect(mocks.update.mock.calls[0][0]).toMatchObject({ limit_amount: 5000, name: "Nubank" });
  });

  it("0 linhas alteradas (sem permissão ou cartão apagado) não diz que salvou", async () => {
    mocks.result = { data: [], error: null };
    renderModal(5000);
    await screen.findByDisplayValue(/5\.000,00/);
    await userEvent.click(screen.getByRole("button", { name: /salvar/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it("mantém os centavos do limite", async () => {
    renderModal(5000.5);
    expect(await screen.findByDisplayValue(/5\.000,50/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /salvar/i }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalled());
    expect(mocks.update.mock.calls[0][0]).toMatchObject({ limit_amount: 5000.5 });
  });
});

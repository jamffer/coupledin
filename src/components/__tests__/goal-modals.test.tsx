import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { EditGoalModal } from "@/components/investments/edit-goal-modal";
import { NewGoalModal } from "@/components/investments/new-goal-modal";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  upload: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { error: mocks.toastError, success: vi.fn() } }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    storage: {
      from: () => ({
        upload: mocks.upload,
        getPublicUrl: () => ({ data: { publicUrl: "https://exemplo/capa.png" } }),
      }),
    },
  },
}));

vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({
    profile: { couple_id: "couple-1" },
    isLoading: false,
  }),
}));

vi.mock("@/hooks/use-goals", () => ({
  goalSchema: z.object({
    title: z.string().min(1, "O titulo e obrigatorio"),
    target_amount: z.coerce.number().positive("O valor alvo deve ser maior que zero"),
    saved_amount: z.coerce.number().min(0).optional(),
    deadline: z.date().optional().nullable(),
    image_url: z.string().optional().nullable(),
    investment_ids: z.array(z.string()).optional(),
  }),
  useCreateGoal: () => ({ mutate: mocks.create, isPending: false }),
  useUpdateGoal: () => ({ mutate: mocks.update, isPending: false }),
  useDeleteGoal: () => ({ mutate: mocks.remove, isPending: false }),
  useGoalInvestmentOptions: () => ({ data: [], isLoading: false }),
}));

describe("goal modals", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits a valid new goal", async () => {
    const user = userEvent.setup();

    render(<NewGoalModal isOpen onClose={vi.fn()} />);

    await user.type(screen.getByLabelText(/t.tulo da meta/i), "Reserva de teste");
    await user.clear(screen.getByLabelText(/valor alvo/i));
    await user.type(screen.getByLabelText(/valor alvo/i), "1000");
    await user.click(screen.getByRole("button", { name: /criar meta/i }));

    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.create.mock.calls[0][0]).toMatchObject({
      title: "Reserva de teste",
      target_amount: 1000,
      saved_amount: 0,
    });
  });

  it("only sends the saved amount when it was edited, so contributions are not erased", async () => {
    const user = userEvent.setup();
    const goal = {
      id: "goal-123",
      couple_id: "couple-1",
      title: "Meta de teste",
      target_amount: 1000,
      saved_amount: 100,
      deadline: null,
      image_url: null,
      created_at: "2026-06-14T00:00:00.000Z",
    };
    render(<EditGoalModal goal={goal} isOpen onClose={vi.fn()} />);

    await user.type(screen.getByLabelText(/t.tulo da meta/i), " nova");
    await user.click(screen.getByRole("button", { name: /salvar/i }));

    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.update.mock.calls[0][0].title).toBe("Meta de teste nova");
    expect(mocks.update.mock.calls[0][0].saved_amount).toBeUndefined();

    await user.clear(screen.getByLabelText(/j. guardado/i));
    await user.type(screen.getByLabelText(/j. guardado/i), "250");
    await user.click(screen.getByRole("button", { name: /salvar/i }));

    expect(mocks.update.mock.calls[1][0].saved_amount).toBe(250);
  });

  it("sends the selected goal id when deletion is confirmed", async () => {
    const user = userEvent.setup();
    const goal = {
      id: "goal-123",
      couple_id: "couple-1",
      title: "Meta de teste",
      target_amount: 1000,
      saved_amount: 100,
      deadline: null,
      image_url: null,
      created_at: "2026-06-14T00:00:00.000Z",
    };

    render(<EditGoalModal goal={goal} isOpen onClose={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /eliminar meta/i }));
    await user.click(screen.getByRole("button", { name: /sim, eliminar meta/i }));

    expect(mocks.remove).toHaveBeenCalledTimes(1);
    expect(mocks.remove.mock.calls[0][0]).toBe("goal-123");
  });
});

describe("foto da meta", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.upload.mockResolvedValue({ data: {}, error: null });
    globalThis.URL.createObjectURL = vi.fn(() => "blob:preview");
  });

  const fileInput = (root: HTMLElement) =>
    root.querySelector('input[type="file"]') as HTMLInputElement;

  it("só aceita JPG, PNG e WebP no seletor", () => {
    render(<NewGoalModal isOpen onClose={vi.fn()} />);
    expect(fileInput(document.body).accept).toBe("image/jpeg,image/png,image/webp");
  });

  it("recusa SVG sem enviar ao armazenamento", async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<NewGoalModal isOpen onClose={vi.fn()} />);
    const svg = new File(["<svg/>"], "capa.svg", { type: "image/svg+xml" });
    await user.upload(fileInput(document.body), svg);
    expect(mocks.toastError).toHaveBeenCalledWith(
      "Arquivo não suportado. Envie uma imagem JPG, PNG ou WebP.",
    );
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("recusa imagem acima de 5 MB na edição da meta", async () => {
    const user = userEvent.setup({ applyAccept: false });
    const goal = {
      id: "goal-123",
      couple_id: "couple-1",
      title: "Meta de teste",
      target_amount: 1000,
      saved_amount: 100,
      deadline: null,
      image_url: null,
      created_at: "2026-06-14T00:00:00.000Z",
    };
    render(<EditGoalModal goal={goal} isOpen onClose={vi.fn()} />);
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "capa.png", { type: "image/png" });
    await user.upload(fileInput(document.body), big);
    expect(mocks.toastError).toHaveBeenCalledWith("Arquivo muito grande. O limite é de 5 MB.");
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("envia PNG válido para a pasta do casal com a extensão do tipo real", async () => {
    const user = userEvent.setup();
    render(<NewGoalModal isOpen onClose={vi.fn()} />);
    const png = new File(["png"], "foto.exe", { type: "image/png" });
    await user.upload(fileInput(document.body), png);
    expect(mocks.upload).toHaveBeenCalledTimes(1);
    expect(mocks.upload.mock.calls[0][0]).toMatch(/^couple-1\/.+\.png$/);
  });
});
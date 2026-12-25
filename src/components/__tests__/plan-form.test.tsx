import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PlanForm } from "@/components/combinado/plan-form";

const onPropose = vi.fn();
const people = [
  { id: "a", name: "Ana" },
  { id: "b", name: "Beto" },
] as const;

function setup() {
  render(<PlanForm people={[...people]} currentMonth="2026-12" onPropose={onPropose} />);
  const user = userEvent.setup();
  const fill = async (label: string, value: string) => {
    const input = screen.getByLabelText(label);
    await user.clear(input);
    if (value) await user.type(input, value);
  };
  const fillAll = async (v: [string, string, string, string, string]) => {
    await fill("Renda de Ana", v[0]);
    await fill("Renda de Beto", v[1]);
    await fill("Contas fixas", v[2]);
    await fill("Dia a dia", v[3]);
    await fill("Futuro", v[4]);
  };
  const propose = () => screen.getByRole("button", { name: "Propor ao parceiro" });
  return { user, fill, fillAll, propose };
}

const option = (name: RegExp) => screen.getByRole("radio", { name }).closest("label")!;

describe("PlanForm", () => {
  beforeEach(() => vi.clearAllMocks());

  it("mostra o livre de cada um nas três formas, como na tabela da R4", async () => {
    const { fillAll } = setup();
    await fillAll(["6.000", "4.000", "3.000", "2.000", "1.000"]);

    expect(within(option(/Proporcional/)).getByText(/Ana R\$\s?2\.400,00 · Beto R\$\s?1\.600,00/)).toBeInTheDocument();
    expect(within(option(/Meio a meio/)).getByText(/Ana R\$\s?3\.000,00 · Beto R\$\s?1\.000,00/)).toBeInTheDocument();
    expect(within(option(/Mesma sobra/)).getByText(/Ana R\$\s?2\.000,00 · Beto R\$\s?2\.000,00/)).toBeInTheDocument();
    expect(screen.getByText(/Livre do casal: R\$\s?4\.000,00/)).toBeInTheDocument();
  });

  it("propõe em centavos, valendo a partir do mês seguinte por padrão", async () => {
    const { fillAll, propose, user } = setup();
    await fillAll(["6.000", "4.000,50", "3.000", "2.000", "1.000"]);
    await user.click(screen.getByRole("radio", { name: /Mesma sobra/ }));
    await user.click(propose());

    expect(onPropose).toHaveBeenCalledWith({
      startsMonth: "2027-01",
      model: "equal_leftover",
      fixed: 300_000,
      daily: 200_000,
      future: 100_000,
      incomes: { a: 600_000, b: 400_050 },
    });
  });

  it("pode valer já neste mês", async () => {
    const { fillAll, propose, user } = setup();
    await fillAll(["6.000", "4.000", "3.000", "2.000", "1.000"]);
    await user.click(screen.getByRole("radio", { name: /Este mês/ }));
    await user.click(propose());
    expect(onPropose.mock.calls[0][0].startsMonth).toBe("2026-12");
  });

  it("partes acima da renda: mostra quanto falta e não deixa propor (R6)", async () => {
    const { fillAll, propose } = setup();
    await fillAll(["6.000", "4.000", "6.000", "4.000", "500"]);
    expect(screen.getByText(/Faltam R\$\s?500,00/)).toBeInTheDocument();
    expect(propose()).toBeDisabled();
  });

  it("livre negativo para um: sugere outra forma e não deixa propor (R6)", async () => {
    const { fillAll, propose, user } = setup();
    await fillAll(["6.000", "2.500", "3.000", "2.000", "1.000"]);
    await user.click(screen.getByRole("radio", { name: /Meio a meio/ }));
    expect(screen.getByText(/Beto ficaria com livre negativo/)).toBeInTheDocument();
    expect(propose()).toBeDisabled();
    await user.click(screen.getByRole("radio", { name: /Proporcional/ }));
    expect(propose()).toBeEnabled();
  });

  it("campo vazio não vira zero", async () => {
    const { fillAll, propose } = setup();
    await fillAll(["6.000", "", "3.000", "2.000", "1.000"]);
    expect(propose()).toBeDisabled();
    expect(screen.queryByText(/Livre do casal/)).not.toBeInTheDocument();
  });

  it("renda zero só depois de confirmar, e então sugere Mesma sobra (decisão 6)", async () => {
    const { fillAll, propose, user } = setup();
    await fillAll(["6.000", "0", "3.000", "1.000", "0"]);
    expect(propose()).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Beto está sem renda este mês?" }));
    expect(screen.getByText(/sugerimos "Mesma sobra"/)).toBeInTheDocument();
    expect(propose()).toBeEnabled();
  });

  it("valor que não é número não deixa propor", async () => {
    const { fillAll, propose } = setup();
    await fillAll(["6.000", "abc", "3.000", "2.000", "1.000"]);
    expect(screen.getByText(/Confira a renda de Beto/)).toBeInTheDocument();
    expect(propose()).toBeDisabled();
  });

  it("avisa que 'Este mês' substitui o combinado já aceito para o mês seguinte (QA R4)", async () => {
    render(
      <PlanForm people={[...people]} currentMonth="2026-12" upcomingMonth="2027-01" onPropose={onPropose} />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: /Este mês/ }));
    expect(screen.getByText(/substitui o combinado já aceito a partir de janeiro de 2027/i)).toBeInTheDocument();
  });

  it("agrupa rendas e partes, descreve cada forma e destaca a escolhida (Designer 9)", async () => {
    const { user } = setup();
    expect(screen.getByRole("group", { name: "Rendas do mês" })).toContainElement(screen.getByLabelText("Renda de Ana"));
    expect(screen.getByRole("group", { name: "As três partes do casal" })).toContainElement(
      screen.getByLabelText("Futuro"),
    );
    expect(within(option(/Proporcional/)).getByText("Cada um contribui conforme quanto ganha")).toBeInTheDocument();
    expect(within(option(/Meio a meio/)).getByText("Cada um paga metade")).toBeInTheDocument();
    expect(within(option(/Mesma sobra/)).getByText("Os dois ficam com o mesmo livre")).toBeInTheDocument();
    expect(option(/Proporcional/)).toHaveClass("border-primary");
    await user.click(screen.getByRole("radio", { name: /Meio a meio/ }));
    expect(option(/Meio a meio/)).toHaveClass("border-primary");
    expect(option(/Proporcional/)).not.toHaveClass("border-primary");
  });

  it("livre negativo aparece com o sinal −", async () => {
    const { fillAll } = setup();
    await fillAll(["6.000", "2.500", "3.000", "2.000", "1.000"]);
    expect(within(option(/Meio a meio/)).getByText(/Beto −R\$\s?500,00/)).toBeInTheDocument();
  });

  it("explica por que ainda não dá para propor", async () => {
    const { fillAll, user } = setup();
    expect(screen.getByText("Preencham as rendas e as três partes para propor.")).toBeInTheDocument();
    await fillAll(["6.000", "0", "3.000", "1.000", "0"]);
    expect(screen.getByText("Confirmem a renda zero para propor.")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Beto está sem renda este mês?" }));
    expect(screen.queryByText(/para propor\.$/)).not.toBeInTheDocument();
  });

  it("enquanto envia, o botão diz Enviando proposta...", () => {
    render(<PlanForm people={[...people]} currentMonth="2026-12" isPending onPropose={onPropose} />);
    expect(screen.getByRole("button", { name: "Enviando proposta..." })).toBeDisabled();
  });

  it("sem combinado agendado, nada de aviso", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("radio", { name: /Este mês/ }));
    expect(screen.queryByText(/substitui/)).not.toBeInTheDocument();
  });
});

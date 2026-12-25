import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ContributeToGoalModal } from "@/components/investments/contribute-to-goal-modal";
import type { Goal } from "@/hooks/use-goals";

vi.mock("@/hooks/use-goals", () => ({
  useContributeToGoal: () => ({ mutate: vi.fn(), isPending: false }),
}));

const goal = {
  id: "g1",
  title: "Viagem",
  target_amount: 1000,
  saved_amount: 100,
} as unknown as Goal;

describe("ContributeToGoalModal", () => {
  it("mostra o mesmo saldo da tela de metas: manual + investimentos ligados", () => {
    render(<ContributeToGoalModal goal={goal} savedAmount={350} isOpen onClose={vi.fn()} />);
    expect(screen.getByText("Já guardado").nextElementSibling).toHaveTextContent(/R\$\s?350,00/);
    expect(screen.getByText("Falta").nextElementSibling).toHaveTextContent(/R\$\s?650,00/);
  });

  it("sem o saldo calculado, usa o valor manual da meta", () => {
    render(<ContributeToGoalModal goal={goal} isOpen onClose={vi.fn()} />);
    expect(screen.getByText("Já guardado").nextElementSibling).toHaveTextContent(/R\$\s?100,00/);
    expect(screen.getByText("Falta").nextElementSibling).toHaveTextContent(/R\$\s?900,00/);
  });
});

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { GoalCover } from "@/components/investments/goal-cover";

describe("GoalCover", () => {
  it("mostra a foto de capa salva na meta", () => {
    render(<GoalCover imageUrl="https://exemplo.test/capa.jpg" title="Viagem" />);
    const img = screen.getByRole("img", { name: "Foto da meta Viagem" });
    expect(img.getAttribute("src")).toBe("https://exemplo.test/capa.jpg");
  });

  it("sem foto não mostra nada", () => {
    const { container } = render(<GoalCover imageUrl={null} title="Viagem" />);
    expect(container.innerHTML).toBe("");
  });
});

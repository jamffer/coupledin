import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ enabled: true }));
vi.mock("@/lib/features", () => ({
  get COMBINADO_ENABLED() {
    return mocks.enabled;
  },
}));

import { ProvisionalSettlementNote } from "@/components/combinado/provisional-settlement-note";

describe("ProvisionalSettlementNote (D4)", () => {
  beforeEach(() => {
    mocks.enabled = true;
  });

  it("com O Combinado ligado, avisa que o acerto antigo é provisório", () => {
    render(<ProvisionalSettlementNote />);
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent(/provisório/i);
    expect(note).toHaveTextContent(/O Combinado/);
  });

  it("com a chave desligada, não mostra nada", () => {
    mocks.enabled = false;
    const { container } = render(<ProvisionalSettlementNote />);
    expect(container).toBeEmptyDOMElement();
  });
});

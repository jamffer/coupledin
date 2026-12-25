import { describe, expect, it } from "vitest";

import { goalSavedAmount } from "@/lib/goal-saved";

describe("goalSavedAmount", () => {
  it("soma aportes avulsos e investimentos vinculados, mesmo com valores parecidos", () => {
    // Antes: diferença de até 2% era tratada como duplicidade e metade sumia.
    expect(goalSavedAmount(5000, 5050)).toBe(10050);
  });
  it("valores iguais também somam", () => {
    expect(goalSavedAmount(1000, 1000)).toBe(2000);
  });
  it("só aportes ou só investimentos", () => {
    expect(goalSavedAmount(300, 0)).toBe(300);
    expect(goalSavedAmount(0, 700)).toBe(700);
  });
  it("arredonda em centavos e ignora valores inválidos", () => {
    expect(goalSavedAmount(0.1, 0.2)).toBe(0.3);
    expect(goalSavedAmount(Number.NaN, 10)).toBe(10);
  });
});

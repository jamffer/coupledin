/**
 * Quanto a meta já tem: aportes avulsos (goals.saved_amount) + valor atual dos
 * investimentos vinculados. Sempre soma; não existe mais a regra que escondia um dos
 * lados quando os dois valores ficavam a até 2% um do outro.
 */
export function goalSavedAmount(manualSaved: number, linkedValue: number): number {
  const cents = (v: number) => (Number.isFinite(v) ? Math.round(v * 100) : 0);
  return (cents(manualSaved) + cents(linkedValue)) / 100;
}

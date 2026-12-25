// API pública do cálculo do Combinado (docs/regras-do-combinado.md).
// Módulo puro: sem tela, sem banco e sem data atual. Todo dinheiro em centavos inteiros (R22).
export type { Cents, PersonId } from "./money";
export { splitByWeights, splitInstallments, toCents } from "./money";

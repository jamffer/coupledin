import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { initialsOf } from "../initials";

describe("initialsOf", () => {
  it("usa a primeira letra do primeiro e do último nome", () => {
    expect(initialsOf("Ana Beatriz Souza")).toBe("AS");
    expect(initialsOf("beto lima")).toBe("BL");
  });

  it("com um nome só, usa as duas primeiras letras", () => {
    expect(initialsOf("Jorge")).toBe("JO");
    expect(initialsOf("Í")).toBe("Í");
  });

  it("sem nome, usa o texto de reserva", () => {
    expect(initialsOf("   ", "EU")).toBe("EU");
    expect(initialsOf(null, "PA")).toBe("PA");
    expect(initialsOf(undefined)).toBe("?");
  });
});

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : listSourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("avatar sem serviço externo", () => {
  it("nenhum arquivo do app envia o nome do casal para o DiceBear", () => {
    const root = join(__dirname, "..", "..");
    const offenders = listSourceFiles(root).filter((file) =>
      readFileSync(file, "utf8").includes("dicebear"),
    );
    expect(offenders).toEqual([]);
  });
});

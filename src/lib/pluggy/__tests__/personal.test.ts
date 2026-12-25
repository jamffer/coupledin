import { describe, expect, it } from "vitest";

import { personalAccessFromEnv } from "@/lib/pluggy/config";

const USER_A = "00000000-0000-0000-0000-00000000000a";
const USER_B = "00000000-0000-0000-0000-00000000000b";
const ITEM_1 = "a5c763cb-0952-457b-9936-630f79c5b016";
const ITEM_2 = "b5c763cb-0952-457b-9936-630f79c5b017";

describe("personalAccessFromEnv (Meu Pluggy, uso pessoal)", () => {
  it("sem variáveis, não há acesso pessoal", () => {
    expect(personalAccessFromEnv({})).toEqual({ entries: [], problems: [] });
  });

  it("lê uma credencial por pessoa, com as conexões escolhidas no Meu Pluggy", () => {
    const { entries, problems } = personalAccessFromEnv({
      PLUGGY_PERSONAL_1_USER_ID: USER_A,
      PLUGGY_PERSONAL_1_CLIENT_ID: " id-a ",
      PLUGGY_PERSONAL_1_CLIENT_SECRET: "secret-a",
      PLUGGY_PERSONAL_1_ITEM_IDS: `${ITEM_1}, ${ITEM_2.toUpperCase()}`,
      PLUGGY_PERSONAL_2_USER_ID: USER_B,
      PLUGGY_PERSONAL_2_CLIENT_ID: "id-b",
      PLUGGY_PERSONAL_2_CLIENT_SECRET: "secret-b",
      PLUGGY_PERSONAL_2_ITEM_IDS: ITEM_1.replace("a5", "c5"),
    });
    expect(problems).toEqual([]);
    expect(entries).toEqual([
      { userId: USER_A, clientId: "id-a", clientSecret: "secret-a", itemIds: [ITEM_1, ITEM_2] },
      {
        userId: USER_B,
        clientId: "id-b",
        clientSecret: "secret-b",
        itemIds: [ITEM_1.replace("a5", "c5")],
      },
    ]);
  });

  it("ignora a pessoa com variável faltando ou inválida e diz só o NOME da variável", () => {
    const { entries, problems } = personalAccessFromEnv({
      PLUGGY_PERSONAL_1_USER_ID: "não é um id",
      PLUGGY_PERSONAL_1_CLIENT_ID: "id-a",
      PLUGGY_PERSONAL_1_CLIENT_SECRET: "secret-a",
      PLUGGY_PERSONAL_1_ITEM_IDS: ITEM_1,
      PLUGGY_PERSONAL_2_USER_ID: USER_B,
      PLUGGY_PERSONAL_2_CLIENT_ID: "id-b",
      PLUGGY_PERSONAL_2_ITEM_IDS: ITEM_2,
    });
    expect(entries).toEqual([]);
    expect(problems).toEqual(["PLUGGY_PERSONAL_1_USER_ID", "PLUGGY_PERSONAL_2_CLIENT_SECRET"]);
    expect(JSON.stringify(problems)).not.toContain("secret");
  });

  it("descarta ids de conexão inválidos", () => {
    const { entries, problems } = personalAccessFromEnv({
      PLUGGY_PERSONAL_1_USER_ID: USER_A,
      PLUGGY_PERSONAL_1_CLIENT_ID: "id-a",
      PLUGGY_PERSONAL_1_CLIENT_SECRET: "secret-a",
      PLUGGY_PERSONAL_1_ITEM_IDS: "xyz",
    });
    expect(entries).toEqual([]);
    expect(problems).toEqual(["PLUGGY_PERSONAL_1_ITEM_IDS"]);
  });

  it("a mesma conexão não pode ter dois donos", () => {
    const { entries, problems } = personalAccessFromEnv({
      PLUGGY_PERSONAL_1_USER_ID: USER_A,
      PLUGGY_PERSONAL_1_CLIENT_ID: "id-a",
      PLUGGY_PERSONAL_1_CLIENT_SECRET: "secret-a",
      PLUGGY_PERSONAL_1_ITEM_IDS: ITEM_1,
      PLUGGY_PERSONAL_2_USER_ID: USER_B,
      PLUGGY_PERSONAL_2_CLIENT_ID: "id-b",
      PLUGGY_PERSONAL_2_CLIENT_SECRET: "secret-b",
      PLUGGY_PERSONAL_2_ITEM_IDS: ITEM_1,
    });
    expect(entries.map((e) => e.userId)).toEqual([USER_A]);
    expect(problems).toEqual(["PLUGGY_PERSONAL_2_ITEM_IDS"]);
  });
});

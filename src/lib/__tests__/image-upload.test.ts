import { describe, expect, it } from "vitest";
import {
  ALLOWED_IMAGE_TYPES,
  IMAGE_ACCEPT,
  MAX_IMAGE_BYTES,
  imageExtension,
  validateImageFile,
} from "../image-upload";

describe("validateImageFile", () => {
  it("aceita JPG, PNG e WebP até 5 MB", () => {
    for (const type of ALLOWED_IMAGE_TYPES) {
      expect(validateImageFile({ type, size: MAX_IMAGE_BYTES })).toBeNull();
    }
  });

  it("recusa SVG, GIF, HEIC e arquivo sem tipo", () => {
    for (const type of ["image/svg+xml", "image/gif", "image/heic", "", "application/pdf"]) {
      expect(validateImageFile({ type, size: 1000 })).toBe(
        "Arquivo não suportado. Envie uma imagem JPG, PNG ou WebP.",
      );
    }
  });

  it("recusa acima de 5 MB", () => {
    expect(validateImageFile({ type: "image/png", size: MAX_IMAGE_BYTES + 1 })).toBe(
      "Arquivo muito grande. O limite é de 5 MB.",
    );
  });

  it("recusa arquivo vazio", () => {
    expect(validateImageFile({ type: "image/png", size: 0 })).toBe(
      "O arquivo está vazio. Escolha outra imagem.",
    );
  });
});

describe("imageExtension", () => {
  it("usa o tipo do arquivo, não o nome", () => {
    expect(imageExtension("image/jpeg")).toBe("jpg");
    expect(imageExtension("image/png")).toBe("png");
    expect(imageExtension("image/webp")).toBe("webp");
  });
});

describe("IMAGE_ACCEPT", () => {
  it("lista só os tipos aceitos pelo bucket", () => {
    expect(IMAGE_ACCEPT).toBe("image/jpeg,image/png,image/webp");
  });
});

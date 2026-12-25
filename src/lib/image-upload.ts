// Regras de imagem enviadas pelo app. Batem com o bucket goal_covers
// (migration 20261227160000: só JPG/PNG/WebP, até 5 MB).

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Valor para o atributo accept do <input type="file">. */
export const IMAGE_ACCEPT = ALLOWED_IMAGE_TYPES.join(",");

const EXTENSIONS: Record<AllowedImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function isAllowedType(type: string): type is AllowedImageType {
  return (ALLOWED_IMAGE_TYPES as readonly string[]).includes(type);
}

/** Mensagem de erro em português, ou null se a imagem pode ser enviada. */
export function validateImageFile(file: { type: string; size: number }): string | null {
  if (!isAllowedType(file.type)) return "Arquivo não suportado. Envie uma imagem JPG, PNG ou WebP.";
  if (file.size <= 0) return "O arquivo está vazio. Escolha outra imagem.";
  if (file.size > MAX_IMAGE_BYTES) return "Arquivo muito grande. O limite é de 5 MB.";
  return null;
}

/** Extensão a partir do tipo real, para não confiar no nome do arquivo. */
export function imageExtension(type: AllowedImageType): string {
  return EXTENSIONS[type];
}

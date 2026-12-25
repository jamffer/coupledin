/** Foto de capa da meta (escolhida em Nova meta / Editar meta). */
export function GoalCover({ imageUrl, title }: { imageUrl?: string | null; title: string }) {
  if (!imageUrl) return null;
  return (
    <div className="-mx-5 -mt-5 mb-1 h-32 overflow-hidden">
      <img
        src={imageUrl}
        alt={`Foto da meta ${title}`}
        loading="lazy"
        className="h-full w-full object-cover"
      />
    </div>
  );
}

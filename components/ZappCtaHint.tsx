import { detectCommentCta } from "@/lib/zapp-cta";

export function ZappCtaHint({
  caption,
  explicit,
  date,
  draft,
}: {
  caption: string;
  explicit?: string;
  date?: string;
  draft: boolean;
}) {
  const match = detectCommentCta(caption, explicit);
  if (!match) return null;
  const overlap =
    match.keyword === "RECUPERA" && ((date && date > "2027-01-14") || match.kind === "conversation");
  return (
    <div
      className={
        "rounded-lg p-3 text-sm " +
        (overlap || match.conflict ? "bg-amber-50 text-amber-950" : "bg-neutral-50 text-neutral-800")
      }
    >
      <strong>Zapp · {match.keyword || "Revisar comentario"}</strong>
      <p>
        {overlap
          ? "RECUPERA activa la inscripción al reto de enero. Usa otra palabra si quieres abrir una conversación."
          : match.conflict
            ? match.evidence
            : draft
              ? "Al programar, verás la comprobación de la regla en Comentarios IG."
              : "Consulta qué regla se ha comprobado para esta publicación."}
      </p>
      <a
        className="inline-block mt-1 underline"
        href="/fisio/contenido/zapp"
        target="_blank"
        rel="noopener noreferrer"
      >
        Ver Comentarios IG
      </a>
    </div>
  );
}

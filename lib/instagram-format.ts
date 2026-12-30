export type InstagramKind = "reel" | "image" | "carousel" | "story";
export function instagramKind(format: string): InstagramKind | null {
  if (["reel", "value_reel", "case_reel", "closing_reel"].includes(format)) return "reel";
  if (["carousel", "belief_carousel", "value_carousel", "exercises_carousel"].includes(format))
    return "carousel";
  if (format === "infographic" || format === "image") return "image";
  return format === "story" ? "story" : null;
}

export type LibraryRule = { id: string; movementId: string; state: string; substitutionText: string | null; loadConstraint: string | null; physioWarning: string | null };
export type LibraryLevel = { id: string; name: string; order: number; rules: LibraryRule[] };
export type LibraryMovement = { id: string; canonicalName: string; displayName: string; aliases: string; isOverhead: boolean; isKipping: boolean };
export type LibraryCategory = { id: string; name: string; slug: string; movements: LibraryMovement[]; levels: LibraryLevel[] };
export const normalizeMovement = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[-_/]+/g, " ").replace(/\s+/g, " ").trim();
const shorthand: Record<string, string[]> = {
  "bar muscle up": ["bmu", "bar muscle ups"], "ring muscle up": ["rmu", "ring muscle ups"],
  "toes to bar": ["t2b", "ttb"], "knees to elbow": ["k2e", "knees to elbows"],
  "hand stand push up": ["hspu", "handstand push ups"], "strict hand stand push up": ["strict hspu"],
  "hand stand walk": ["hsw", "handstand walk"], "overhead squat": ["ohs"],
  "kipping pull up": ["pull ups", "pull up", "dominadas"], "power snatch": ["snatch", "snatches"],
  "kipping chest to bar": ["c2b", "chest to bar"], "dumbell snatch": ["db snatch", "dumbbell snatch"],
  "dumbell thruster": ["db thruster", "dumbbell thruster"], "row erg": ["row", "rowing", "remo"],
  "run": ["running", "carrera", "correr"], "bike erg": ["bike", "bikeerg"],
};
export function identifyLibraryMovements(line: string, catalog: LibraryCategory[]) {
  const text = normalizeMovement(line);
  const candidates = catalog.flatMap(category => category.movements.flatMap(movement => {
    const names = [movement.displayName, movement.canonicalName, ...movement.aliases.split(","), ...(shorthand[normalizeMovement(movement.displayName)] || [])];
    return names.map(name => ({category, movement, alias: normalizeMovement(name)})).filter(item => item.alias.length > 1);
  })).sort((a,b) => b.alias.length - a.alias.length);
  const hits: {start:number;end:number;category:LibraryCategory;movement:LibraryMovement}[] = [];
  for (const item of candidates) {
    const escaped = item.alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    for (const match of text.matchAll(new RegExp(`(^|[^a-z])(${escaped}(?:s|es)?)(?=$|[^a-z])`, "g"))) {
      const start = match.index! + match[1].length, end = start + match[2].length;
      if (!hits.some(hit => start < hit.end && end > hit.start)) hits.push({ start, end, category:item.category, movement:item.movement });
    }
  }
  return hits.sort((a,b)=>a.start-b.start);
}

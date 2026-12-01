// Readable labels for raw backend values. Raw values stay as-is in data;
// map them only when displaying.

const PHASES: Record<string, string> = {
  resolve_identity: "identity resolution",
  identity_resolution: "identity resolution",
  fetch_websites: "website evidence",
  website_enrichment: "website evidence",
  ai_determination: "AI determination",
  category_classification: "category classification",
  risk_assessment: "risk assessment",
};

/** Analysis phase, e.g. "ai_determination" → "AI determination". Unknown values get underscores replaced. */
export function phaseLabel(phase: string): string {
  return PHASES[phase] ?? phase.replaceAll("_", " ");
}

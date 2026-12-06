// Plain-language explanations for backend codes on the application and
// context pages. The raw code is always shown next to the explanation so it
// stays traceable. Codes come from backend/app (identity, ai_determination,
// enrichment, category and pipeline/risk). Unknown codes fall back to the raw code.

const TEXT: Record<string, string> = {
  // Identity basis and reasons
  exact_root_domain: "The domain matches one known tool in the AI tool catalog.",
  tool_metadata_match: "Matched a row in the supplied tool metadata by domain and name.",
  public_hostname: "Identified from its public hostname.",
  ambiguous_known_match: "The domain matches more than one catalog tool, so no single tool was chosen.",
  insufficient_identity_evidence: "Not enough evidence to say which tool this is.",

  // AI determination stages
  jev_judge: "Decided by the AI judge model from the tool's description.",
  keyword_gate: "The description has no AI-related wording, so it was marked not AI without the judge model.",
  insufficient_text: "The homepage had too little text to judge.",
  no_evidence: "No description was available to judge.",

  // Why there was no description (website fetch outcomes)
  blocked_destination: "The homepage was not fetched because the address is blocked (for example a private or example address).",
  not_usable_response: "The homepage responded, but not with a usable web page.",
  fetch_failed: "The homepage could not be reached (timeout, connection or certificate failure).",
  robots_disallowed: "The site's robots rules do not allow fetching the homepage.",
  not_fetched: "The homepage was never fetched.",

  // Evidence sources
  homepage: "Homepage text",
  supplied_description: "Description from the supplied tool metadata",
  catalog: "AI tool catalog listing",

  // Category methods and reasons
  semantic_neighbor_vote: "Voted by the most similar tools in the catalog.",
  neighbor_vote_below_cutoff: "The similar tools did not agree strongly enough on one category.",
  no_evidence_text: "There was no description to compare with other tools.",
  ai_determination_unresolved: "Not applicable because the AI determination is unresolved.",
  ai_determination_non_ai: "Not applicable because the application was judged not to be AI.",

  // Contexts, policy and risk
  identity_unresolved: "Not applicable because the tool's identity is unresolved.",
  // Not assessed usage contexts (unresolved tools, kept visible for review)
  ai_status_unresolved: "Not assessed because it is unknown whether this tool is AI.",
  not_in_ai_inventory: "This tool is not in the AI tool inventory.",
  tool_not_assessed: "No risk tier was assigned because this tool could not be assessed. It is flagged for review.",
  no_usage_context: "Not applicable because there is no usage context.",
  high_tier: "The usage context is in the High tier.",
  unapproved_tool: "The tool is not approved by policy.",
  approved_tool: "The tool is approved by policy.",
  customer_data_training_permitted: "The vendor may train on customer data.",
  no_customer_data_training: "The vendor does not train on customer data.",
  admin_controls_available: "Admin controls are available.",
  admin_controls_absent: "No admin controls are available.",
  insufficient_evidence_for_tier: "Not enough facts to assign a tier.",
  all_rubric_facts_unknown: "Every fact the rules need is unknown.",
  other_classifiable_case: "Classified by the remaining rules.",
};

/** Plain explanation for a backend code, or null when we have none. */
export function explain(code: string | null | undefined): string | null {
  return code ? (TEXT[code] ?? null) : null;
}

const METHOD: Record<string, string> = {
  catalog: "From the catalog",
  semantic_neighbor_vote: "Similar tools vote",
};

export function methodLabel(method: string): string {
  return METHOD[method] ?? method.replaceAll("_", " ");
}

const SOURCE: Record<string, string> = {
  homepage: "Homepage",
  supplied_description: "Supplied description",
  catalog: "Catalog listing",
};

export function sourceLabel(kind: string): string {
  return SOURCE[kind] ?? kind.replaceAll("_", " ");
}

const FACTS: Record<string, string> = {
  policy_status: "Policy status",
  training_on_customer_data: "Vendor may train on customer data",
  admin_controls_available: "Admin controls available",
};

/** A risk rubric fact name, e.g. "training_on_customer_data". */
export function factLabel(name: string): string {
  return FACTS[name] ?? name.replaceAll("_", " ");
}

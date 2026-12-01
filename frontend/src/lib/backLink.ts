// "Back" links carry the page you came from in ?back=. Only follow paths
// inside this app's findings pages, never another site.

const ALLOWED = /^\/(overview|tools|risk|events|runs)(\/|\?|$)/;

export function safeBack(back: string | string[] | undefined, fallback: string): string {
  const b = Array.isArray(back) ? back[0] : back;
  return b && ALLOWED.test(b) ? b : fallback;
}

/** Label for a back link, from where it goes. */
export function backLabel(href: string): string {
  if (href.startsWith("/tools")) return "Back to AI Inventory";
  if (href.startsWith("/risk")) return "Back to Risk";
  if (href.startsWith("/events")) return "Back to events";
  if (href.startsWith("/overview")) return "Back to Overview";
  if (/^\/runs\/[^/]+\/applications\//.test(href)) return "Back to application";
  if (/^\/runs\/[^/]+\/contexts\//.test(href)) return "Back to usage context";
  return "Back";
}

const MAX_BACK_LENGTH = 1000;

/**
 * The current page as a back target for links leaving it. Back links nest
 * (context → application → context …), so past a length cap the page's own
 * back link is dropped and the chain restarts from here.
 */
export function backTarget(pathname: string, searchParams: URLSearchParams): string {
  const full = `${pathname}${searchParams.size ? `?${searchParams}` : ""}`;
  if (full.length <= MAX_BACK_LENGTH) return full;
  const p = new URLSearchParams(searchParams);
  p.delete("back");
  return `${pathname}${p.size ? `?${p}` : ""}`;
}

import type { Metadata } from "next";
import EventList from "@/features/events/EventList";
import { parseEventFilters } from "@/features/events/filters";
import ScopeBar from "@/features/scope/ScopeBar";
import { safeBack } from "@/lib/backLink";
import { parseScope } from "@/lib/scope";

export const metadata: Metadata = { title: "Events · Cyera" };

export default async function EventsPage({ searchParams }: PageProps<"/events">) {
  const params = await searchParams;
  const scope = parseScope(params);
  const filters = parseEventFilters(params);
  const back = params.back ? safeBack(params.back, "/risk") : null;
  return (
    <section>
      <h1 className="text-2xl font-bold">Activity events</h1>
      <p className="mt-2 text-sm text-muted">
        The individual events behind an application or usage context, as they were uploaded, with what the analysis made of each one.
      </p>
      <div className="mt-6">
        <ScopeBar scope={scope} />
      </div>
      <div className="mt-4">
        <EventList scope={scope} filters={filters} backHref={back} />
      </div>
    </section>
  );
}

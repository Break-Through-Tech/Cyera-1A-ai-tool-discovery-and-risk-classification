import PageHeader from "@/components/layout/PageHeader";
import type { Metadata } from "next";
import EventList from "@/features/events/EventList";
import { parseEventFilters } from "@/features/events/filters";
import ScopeBar from "@/features/scope/ScopeBar";
import { safeBack } from "@/lib/backLink";
import { parseScope } from "@/lib/scope";

export const metadata: Metadata = { title: "Events · Cyera" };

export default async function EventsPage({
  searchParams,
}: PageProps<"/events">) {
  const params = await searchParams;
  const scope = parseScope(params);
  const filters = parseEventFilters(params);
  const back = params.back ? safeBack(params.back, "/risk") : null;
  return (
    <section>
      <PageHeader
        title="Activity events"
        description="Trace a finding back to the original activity and its evidence."
      />
      <div className="mt-6">
        <ScopeBar scope={scope} />
      </div>
      <div className="mt-4">
        <EventList scope={scope} filters={filters} backHref={back} />
      </div>
    </section>
  );
}

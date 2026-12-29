import { createFileRoute } from "@tanstack/react-router";

import { StaffList } from "#/components/staff/staff-list.tsx";
import { shownStaff } from "#/components/staff/staff-refusals.ts";
import { NoStaffAccess } from "#/components/staff/no-staff-access.tsx";
import { getStaff } from "#/server/staff.functions.ts";

export const Route = createFileRoute("/_app/personal/")({
  head: () => ({ meta: [{ title: "Personal · ringmaster" }] }),
  loader: async () => shownStaff(await getStaff()),
  component: Staff,
});

function Staff() {
  const result = Route.useLoaderData();
  return result.ok ? <StaffList staff={result.staff} /> : <NoStaffAccess />;
}

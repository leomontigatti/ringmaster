import { createFileRoute } from "@tanstack/react-router";

import { MemberPage } from "#/components/staff/member-page.tsx";
import { shownStaff } from "#/components/staff/staff-refusals.ts";
import { NoStaffAccess } from "#/components/staff/no-staff-access.tsx";
import { MissingRecord } from "#/components/ui/page-notice.tsx";
import { getMember } from "#/server/staff.functions.ts";

export const Route = createFileRoute("/_app/personal/$memberId")({
  head: () => ({ meta: [{ title: "Personal · ringmaster" }] }),
  loader: async ({ params }) =>
    shownStaff(await getMember({ data: { memberId: params.memberId } })),
  component: Member,
});

function Member() {
  const result = Route.useLoaderData();
  if (result.ok) {
    // Another one starts anew, with no dialog left open.
    return <MemberPage key={result.member.memberId} member={result.member} />;
  }
  return result.reason === "forbidden" ? (
    <NoStaffAccess />
  ) : (
    <MissingRecord
      title="No encontramos a esta persona"
      list={{ label: "Personal", to: "/personal" }}
    />
  );
}

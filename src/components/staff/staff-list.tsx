import { ArchiveIcon, PlusIcon, ShieldIcon, UserCogIcon } from "lucide-react";
import { useState } from "react";

import { ArchivedBadge } from "#/components/staff/archived.tsx";
import { NewMemberDialog } from "#/components/staff/staff-dialogs.tsx";
import { DataTable } from "#/components/ui/data-table.tsx";
import type { Column } from "#/components/ui/data-table.tsx";
import { HeaderButton, ListPage, RecordLink } from "#/components/ui/record-page.tsx";
import { useList } from "#/components/ui/use-list.ts";
import type { Filter } from "#/components/ui/use-list.ts";
import { useDialog } from "#/hooks/use-dialog.ts";
import { roleLabels, rolesLabel } from "#/lib/staff.ts";
import type { StaffMember } from "#/organization/staff.ts";

type Row = StaffMember & { id: string };

const columns: Column<Row>[] = [
  {
    id: "name",
    header: "Nombre",
    sortBy: ({ name }) => name,
    cell: ({ memberId, name }) => (
      <RecordLink to="/personal/$memberId" params={{ memberId }}>
        {name}
      </RecordLink>
    ),
    badge: ({ active }) => <ArchivedBadge active={active} />,
  },
  { id: "email", header: "Correo", hideOnPhone: true, cell: ({ email }) => email },
  { id: "roles", header: "Roles", cell: ({ roles }) => rolesLabel(roles) },
];

const filters: Filter<Row>[] = [
  {
    id: "role",
    label: "Rol",
    icon: ShieldIcon,
    options: Object.entries(roleLabels).map(([value, label]) => ({ value, label })),
    holds: ({ roles }, value) => roles.some((role) => role === value),
  },
];

export function StaffList({ staff }: { staff: StaffMember[] }) {
  const adding = useDialog();
  const [archived, setArchived] = useState<string | null>(null);
  const list = useList({
    rows: staff
      .filter(({ active }) => active || archived !== null)
      .map((member) => ({ ...member, id: member.memberId })),
    columns,
    filters,
    search: {
      label: "Buscar persona",
      placeholder: "Buscar por nombre o correo",
      of: ({ name, email }) => [name, email],
    },
  });
  return (
    <ListPage
      title="Personal"
      action={<HeaderButton icon={PlusIcon} label="Nueva persona" onClick={adding.show} />}
    >
      {/* An organization always has an active admin, so the list is never empty. */}
      <DataTable
        icon={UserCogIcon}
        columns={columns}
        {...list}
        filters={[
          ...(list.filters ?? []),
          {
            id: "archived",
            label: "Archivados",
            icon: ArchiveIcon,
            options: [{ value: "included", label: "Incluidos" }],
            value: archived,
            onPick: setArchived,
          },
        ]}
      />
      <NewMemberDialog {...adding.shown} />
    </ListPage>
  );
}

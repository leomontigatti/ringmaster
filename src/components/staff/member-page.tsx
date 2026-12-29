import { useRouter } from "@tanstack/react-router";
import { ArchiveIcon, ArchiveRestoreIcon, KeyRoundIcon } from "lucide-react";
import { useState } from "react";

import { serverAnswer, shownPath } from "#/components/save-failure.ts";
import { ArchivedBadge } from "#/components/staff/archived.tsx";
import { RolesDialog, StartingPasswordDialog } from "#/components/staff/staff-dialogs.tsx";
import { staffRefusals } from "#/components/staff/staff-refusals.ts";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { Button } from "#/components/ui/button.tsx";
import { ConfirmDialog } from "#/components/ui/confirm-dialog.tsx";
import { DropdownMenuItem, DropdownMenuSeparator } from "#/components/ui/dropdown-menu.tsx";
import { Facts } from "#/components/ui/facts.tsx";
import { RecordCard } from "#/components/ui/record-card.tsx";
import { ActionsMenu, EditButton, RecordPage } from "#/components/ui/record-page.tsx";
import { toast } from "#/components/ui/toast.ts";
import { useDialog } from "#/hooks/use-dialog.ts";
import { rolesLabel } from "#/lib/staff.ts";
import type { StaffMember } from "#/organization/staff.ts";
import { changeMemberActive } from "#/server/staff.functions.ts";

export function MemberPage({ member }: { member: StaffMember }) {
  const { memberId, name, active } = member;
  const router = useRouter();
  const editing = useDialog();
  const archiving = useDialog();
  const assigning = useDialog();
  const [isChanging, setChanging] = useState(false);

  async function setActive(next: boolean) {
    setChanging(true);
    const answer = await serverAnswer("member-active", shownPath(router), () =>
      changeMemberActive({ data: { memberId, active: next } }),
    );
    if (answer?.ok) {
      await router.invalidate();
    } else if (answer) {
      toast.destructive(staffRefusals[answer.reason].text);
    }
    setChanging(false);
  }

  return (
    <RecordPage
      title={name}
      parent={{ label: "Personal", to: "/personal" }}
      status={<ArchivedBadge active={active} />}
      alert={
        !active && (
          <Alert variant="info" role="status">
            <AlertTitle>Persona archivada</AlertTitle>
            <AlertDescription>No puede ingresar a ringmaster.</AlertDescription>
            <AlertAction>
              <Button variant="link" pending={isChanging} onClick={() => void setActive(true)}>
                Restaurar
              </Button>
            </AlertAction>
          </Alert>
        )
      }
      actions={
        <ActionsMenu>
          <DropdownMenuItem value="password" onClick={assigning.show}>
            <KeyRoundIcon aria-hidden="true" /> Asignar contraseña inicial
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {active ? (
            <DropdownMenuItem value="archive" destructive onClick={archiving.show}>
              <ArchiveIcon aria-hidden="true" /> Archivar
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              value="restore"
              disabled={isChanging}
              onClick={() => void setActive(true)}
            >
              <ArchiveRestoreIcon aria-hidden="true" /> Restaurar
            </DropdownMenuItem>
          )}
        </ActionsMenu>
      }
    >
      <RecordCard title="Datos" action={<EditButton onClick={editing.show} />}>
        <Facts
          facts={[
            { label: "Correo", value: member.email, wide: true },
            { label: "Roles", value: rolesLabel(member.roles) },
          ]}
        />
      </RecordCard>
      <RolesDialog member={member} {...editing.shown} />
      <StartingPasswordDialog member={member} {...assigning.shown} />
      <ConfirmDialog
        {...archiving.shown}
        title={`¿Archivar a ${name}?`}
        description="No va a poder ingresar a ringmaster hasta que se restaure."
        confirmLabel="Archivar"
        onConfirm={() => setActive(false)}
      />
    </RecordPage>
  );
}

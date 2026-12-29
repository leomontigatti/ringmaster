import { useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactNode } from "react";

import { SaveForm } from "#/components/save-form.tsx";
import { RolesField } from "#/components/staff/roles-field.tsx";
import { staffRefusals } from "#/components/staff/staff-refusals.ts";
import { Dialog, DialogContent, DialogHeader } from "#/components/ui/dialog.tsx";
import { useDialogForm } from "#/components/ui/dialog-form.ts";
import { Field } from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { PasswordInput } from "#/components/ui/password-input.tsx";
import { toast } from "#/components/ui/toast.ts";
import { useSave } from "#/hooks/use-save.ts";
import { requiredText } from "#/lib/form-text.ts";
import { newPasswordProblem, passwordHint } from "#/lib/password-change.ts";
import { memberUpdateSchema, staffInputSchema } from "#/lib/staff.ts";
import type { StaffInput } from "#/lib/staff.ts";
import type { StaffMember } from "#/organization/staff.ts";
import { addStaffMember, editMember, resetStartingPassword } from "#/server/staff.functions.ts";

// The staff's forms, each in a dialog over the page that opens it.

interface Shown {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const FormDialog = (
  props: Shown & { title: string; description?: string; children: ReactNode },
) => (
  <Dialog open={props.open} onOpenChange={props.onOpenChange}>
    <DialogContent>
      <DialogHeader title={props.title} description={props.description} />
      {props.children}
    </DialogContent>
  </Dialog>
);

const oneRole = "Elegí al menos un rol.";

/** `Nueva persona`: once created, her page opens. */
export const NewMemberDialog = (shown: Shown) => (
  <FormDialog {...shown} title="Nueva persona">
    <NewMember onClose={() => shown.onOpenChange(false)} />
  </FormDialog>
);

function NewMember({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const router = useRouter();
  const [values, setValues] = useState<Omit<StaffInput, "roles"> & { roles: string[] }>({
    name: "",
    email: "",
    password: "",
    roles: [],
  });
  const { problems, setProblems, isSaving, save } = useSave("member-create", staffRefusals);
  const leave = useDialogForm({ values, isSaving });

  function problemOf(key: PropertyKey) {
    if (key === "roles") {
      return oneRole;
    }
    if (key === "email" && values.email.trim() !== "") {
      return "Revisá el correo.";
    }
    if (key === "password") {
      return newPasswordProblem(values.password) ?? requiredText;
    }
    return key === "name" && values.name.trim() !== "" ? "Hasta 200 caracteres." : requiredText;
  }

  function submit() {
    const input = staffInputSchema.safeParse(values);
    const wrong = new Set(input.error?.issues.map(({ path }) => path[0] ?? "form"));
    if (newPasswordProblem(values.password)) {
      wrong.add("password");
    }
    if (!input.success || wrong.size > 0) {
      setProblems(new Map([...wrong].map((key) => [key, problemOf(key)])));
      return;
    }
    void save(
      () => addStaffMember({ data: input.data }),
      async ({ member }, isHere) => {
        await router.invalidate();
        if (isHere()) {
          onClose();
          await navigate({ to: "/personal/$memberId", params: { memberId: member.memberId } });
        }
      },
    );
  }

  const text = (key: "email" | "name" | "password") => ({
    value: values[key],
    onValueChange: (value: string) => setValues((held) => ({ ...held, [key]: value })),
  });
  return (
    <SaveForm
      problems={problems}
      isSaving={isSaving}
      submitLabel="Crear persona"
      onSubmit={submit}
      onCancel={() => leave(onClose)}
    >
      <Field label="Nombre" problem={problems.get("name")}>
        <Input {...text("name")} autoComplete="off" />
      </Field>
      <Field label="Correo" problem={problems.get("email")}>
        <Input
          {...text("email")}
          type="email"
          autoComplete="off"
          placeholder="nombre@ejemplo.com"
        />
      </Field>
      <Field
        label="Contraseña inicial"
        hint={`${passwordHint} La cambia al ingresar por primera vez.`}
        problem={problems.get("password")}
      >
        <PasswordInput {...text("password")} autoComplete="new-password" />
      </Field>
      <RolesField
        value={values.roles}
        onChange={(roles) => setValues((held) => ({ ...held, roles }))}
        problem={problems.get("roles")}
      />
    </SaveForm>
  );
}

export const RolesDialog = ({ member, ...shown }: Shown & { member: StaffMember }) => (
  <FormDialog
    {...shown}
    title={`Roles de ${member.name}`}
    description="El nombre y el correo son los de su cuenta y no se cambian desde acá."
  >
    <MemberRoles member={member} onClose={() => shown.onOpenChange(false)} />
  </FormDialog>
);

function MemberRoles({ member, onClose }: { member: StaffMember; onClose: () => void }) {
  const router = useRouter();
  const [roles, setRoles] = useState<string[]>(member.roles);
  const { problems, setProblems, isSaving, save } = useSave("member-save", staffRefusals);
  const leave = useDialogForm({ values: roles.toSorted(), isSaving });

  function submit() {
    const input = memberUpdateSchema.safeParse({ memberId: member.memberId, roles });
    if (input.success) {
      void save(
        () => editMember({ data: input.data }),
        async () => {
          await router.invalidate();
          onClose();
        },
      );
    } else {
      setProblems(new Map([["roles", oneRole]]));
    }
  }

  return (
    <SaveForm
      problems={problems}
      isSaving={isSaving}
      submitLabel="Guardar cambios"
      onSubmit={submit}
      onCancel={() => leave(onClose)}
    >
      <RolesField value={roles} onChange={setRoles} problem={problems.get("roles")} />
    </SaveForm>
  );
}

export const StartingPasswordDialog = ({ member, ...shown }: Shown & { member: StaffMember }) => (
  <FormDialog
    {...shown}
    title="Asignar contraseña inicial"
    description={`Reemplaza la contraseña actual de ${member.name}, que la cambia al ingresar.`}
  >
    <StartingPassword member={member} onClose={() => shown.onOpenChange(false)} />
  </FormDialog>
);

function StartingPassword({ member, onClose }: { member: StaffMember; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const { problems, setProblems, isSaving, save } = useSave("starting-password", staffRefusals);
  const leave = useDialogForm({ values: password, isSaving });

  function submit() {
    const problem = newPasswordProblem(password);
    if (problem) {
      setProblems(new Map([["password", problem]]));
      return;
    }
    void save(
      () => resetStartingPassword({ data: { memberId: member.memberId, password } }),
      () => {
        onClose();
        toast.success("Contraseña asignada");
      },
    );
  }

  return (
    <SaveForm
      problems={problems}
      isSaving={isSaving}
      submitLabel="Asignar contraseña"
      onSubmit={submit}
      onCancel={() => leave(onClose)}
    >
      <Field label="Contraseña inicial" hint={passwordHint} problem={problems.get("password")}>
        <PasswordInput value={password} onValueChange={setPassword} autoComplete="new-password" />
      </Field>
    </SaveForm>
  );
}

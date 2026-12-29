import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { SaveForm, requiredText } from "#/components/save-form.tsx";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { Card, CardContent } from "#/components/ui/card.tsx";
import { Field } from "#/components/ui/field.tsx";
import { PasswordInput } from "#/components/ui/password-input.tsx";
import { TopBar } from "#/components/ui/top-bar.tsx";
import { useSave } from "#/hooks/use-save.ts";
import { fitsMaxPasswordBytes, minPasswordLength, passwordHint } from "#/lib/password-change.ts";
import { changePassword } from "#/server/account.functions.ts";

export const Route = createFileRoute("/_app/cambiar-contrasena")({
  head: () => ({ meta: [{ title: "Cambiar contraseña · ringmaster" }] }),
  component: ChangePassword,
});

const tooShort = "Es muy corta.";
const tooLong = "Es muy larga.";
const samePassword = "Es la misma que la actual.";

function newPasswordProblem(values: { current: string; next: string }) {
  if (values.next === "") {
    return requiredText;
  }
  if (values.next.length < minPasswordLength) {
    return tooShort;
  }
  if (!fitsMaxPasswordBytes(values.next)) {
    return tooLong;
  }
  return values.next === values.current ? samePassword : undefined;
}

function repeatedProblem(values: { next: string; repeated: string }) {
  if (values.repeated === "") {
    return requiredText;
  }
  return values.repeated === values.next ? undefined : "Las contraseñas no coinciden.";
}

function ChangePassword() {
  const { viewer } = Route.useRouteContext();
  const router = useRouter();
  const [values, setValues] = useState({ current: "", next: "", repeated: "" });
  const { problems, setProblems, isSaving, save } = useSave("password-change", {
    unauthenticated: { text: "Tu sesión terminó. Ingresá de nuevo." },
    forbidden: { text: "No tenés permiso para hacer esto." },
    mustChangePassword: { text: "Elegí una contraseña nueva para continuar." },
    invalidInput: { text: "Revisá los datos." },
    wrongPassword: { field: "current", text: "No es la contraseña actual." },
    passwordTooShort: { field: "next", text: tooShort },
    passwordTooLong: { field: "next", text: tooLong },
    passwordRejected: { field: "next", text: "Es demasiado común." },
    samePassword: { field: "next", text: samePassword },
  });

  function submit() {
    const wrong = Object.entries({
      current: values.current === "" ? requiredText : undefined,
      next: newPasswordProblem(values),
      repeated: repeatedProblem(values),
    }).flatMap(([key, problem]) => (problem ? [[key, problem] as const] : []));
    if (wrong.length > 0) {
      setProblems(new Map(wrong));
      return;
    }
    const data = { currentPassword: values.current, newPassword: values.next };
    void save(
      () => changePassword({ data }),
      async () => {
        await router.invalidate();
        await router.navigate({ to: "/" });
      },
    );
  }

  const password = (key: keyof typeof values) => ({
    value: values[key],
    onValueChange: (value: string) => setValues((held) => ({ ...held, [key]: value })),
  });
  return (
    <>
      <TopBar title="Cambiar contraseña" />
      <div className="mx-auto flex w-full max-w-sm flex-col gap-4 p-4 sm:py-10">
        {viewer.mustChangePassword && (
          <Alert variant="info" role="status">
            <AlertTitle>Elegí tu contraseña</AlertTitle>
            <AlertDescription>
              Reemplaza la inicial que te dieron. Después seguís a ringmaster.
            </AlertDescription>
          </Alert>
        )}
        <Card>
          <CardContent>
            <SaveForm
              problems={problems}
              isSaving={isSaving}
              submitLabel="Cambiar contraseña"
              onSubmit={submit}
            >
              <Field label="Contraseña actual" problem={problems.get("current")}>
                <PasswordInput {...password("current")} autoComplete="current-password" />
              </Field>
              <Field label="Contraseña nueva" hint={passwordHint} problem={problems.get("next")}>
                <PasswordInput {...password("next")} autoComplete="new-password" />
              </Field>
              <Field label="Repetí la contraseña nueva" problem={problems.get("repeated")}>
                <PasswordInput {...password("repeated")} autoComplete="new-password" />
              </Field>
            </SaveForm>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

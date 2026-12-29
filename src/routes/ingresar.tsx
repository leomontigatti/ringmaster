import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import * as z from "zod";

import { HydrationMark } from "#/components/hydration-mark.tsx";
import { SaveForm } from "#/components/save-form.tsx";
import { ClerkSignIn } from "#/components/sign-in-provider.tsx";
import { CardPage } from "#/components/ui/card-page.tsx";
import { Field } from "#/components/ui/field.tsx";
import { Select } from "#/components/ui/select.tsx";
import { useSave } from "#/hooks/use-save.ts";
import { returnPath } from "#/lib/return-path.ts";
import { signInArrival } from "#/lib/sign-in-arrival.ts";
import { rolesLabel } from "#/lib/staff.ts";
import { startNewSession } from "#/lib/session-change.ts";
import { getViewer } from "#/server/account.functions.ts";
import { getSignIn, signInAsDevMember } from "#/server/sign-in.functions.ts";

/**
 * `volver` is the page asked for before signing in, which signing in lands on:
 * a path of this app only (`returnPath`), so a link cannot send the member elsewhere.
 */
const searchSchema = z.object({
  volver: z.string().transform(returnPath).optional().catch(undefined),
});

export const Route = createFileRoute("/ingresar")({
  head: () => ({ meta: [{ title: "Ingresar · ringmaster" }] }),
  validateSearch: searchSchema,
  // The page renders only once the server answered that no member is signed
  // in: Clerk's sign-in then tells someone signed in to Clerk they have no
  // access. A failed check is an error to retry, never "no access".
  beforeLoad: async ({ search }) => {
    const arrival = signInArrival(await getViewer());
    if (arrival === "signedIn") {
      throw redirect({ href: search.volver ?? "/" });
    }
    if (arrival === "failed") {
      throw new Error("The server could not say who is signed in");
    }
  },
  loader: () => getSignIn(),
  component: SignIn,
});

function SignIn() {
  const signIn = Route.useLoaderData();
  const returnTo = Route.useSearch().volver ?? "/";
  return (
    <>
      {signIn.mode === "dev" ? (
        <CardPage title="Ingresar a ringmaster">
          <DevSignIn members={signIn.members} returnTo={returnTo} />
        </CardPage>
      ) : (
        <ClerkSignIn returnTo={returnTo} />
      )}
      <HydrationMark />
    </>
  );
}

/**
 * The dev sign-in, with no Clerk key (a fresh clone, the browser suite): pick
 * one of the dev organization's members, no password.
 */
function DevSignIn(props: {
  members: readonly { userId: string; name: string; roles: Parameters<typeof rolesLabel>[0] }[];
  returnTo: string;
}) {
  const [userId, setUserId] = useState(props.members[0]?.userId ?? "");
  const { problems, isSaving, save } = useSave("dev-sign-in", {
    notDevMode: { text: "Este servidor no usa el ingreso de desarrollo." },
    unknownMember: { text: "Esa persona ya no está activa." },
  });

  return (
    <SaveForm
      problems={problems}
      failedTitle="No pudimos iniciar sesión"
      isSaving={isSaving}
      submitLabel="Ingresar"
      onSubmit={() =>
        void save(
          () => signInAsDevMember({ data: { userId } }),
          () => startNewSession(props.returnTo),
        )
      }
    >
      <Field label="Miembro">
        <Select
          value={userId}
          onValueChange={setUserId}
          options={props.members.map((member) => ({
            value: member.userId,
            label: `${member.name} (${rolesLabel(member.roles)})`,
          }))}
        />
      </Field>
    </SaveForm>
  );
}

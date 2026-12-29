import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { AppMenu, MemberMenu } from "#/components/app-menu.tsx";
import { passwordChangePath } from "#/components/app-nav.ts";
import { HydrationMark } from "#/components/hydration-mark.tsx";
import { AppFrame } from "#/components/ui/sidebar.tsx";
import { useSessionGuard } from "#/hooks/use-session-guard.ts";
import { sidebarStartsFolded } from "#/lib/sidebar-state.ts";
import { getViewer } from "#/server/account.functions.ts";

// Every signed-in screen sits under this layout. A member who must still
// replace the starting password is held on the change-password screen.
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const result = await getViewer();
    if (!result.ok) {
      // Signing in lands back on the page asked for.
      throw redirect({
        to: "/ingresar",
        search: { volver: location.href === "/" ? undefined : location.href },
      });
    }
    if (result.viewer.mustChangePassword && location.pathname !== passwordChangePath) {
      throw redirect({ to: passwordChangePath });
    }
    return { viewer: result.viewer };
  },
  loader: () => ({ startsFolded: sidebarStartsFolded() }),
  // A signed-in page holds the organization's data: the browser
  // keeps no copy, so Back after a sign-out cannot show it to the next person.
  headers: () => ({ "Cache-Control": "no-store" }),
  component: AppShell,
});

function AppShell() {
  const { viewer } = Route.useRouteContext();
  const { startsFolded } = Route.useLoaderData();
  useSessionGuard(viewer.userId);

  return (
    <>
      <AppFrame
        startsFolded={startsFolded}
        header={<MemberMenu viewer={viewer} />}
        menu={<AppMenu roles={viewer.roles} />}
      >
        <Outlet />
      </AppFrame>
      <HydrationMark />
    </>
  );
}

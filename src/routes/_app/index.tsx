import { createFileRoute } from "@tanstack/react-router";
import { HouseIcon } from "lucide-react";

import { EmptyState } from "#/components/ui/empty-state.tsx";
import { TopBar } from "#/components/ui/top-bar.tsx";

// The home page every member opens on: empty until the first areas land.
export const Route = createFileRoute("/_app/")({
  head: () => ({ meta: [{ title: "Inicio · ringmaster" }] }),
  component: Home,
});

function Home() {
  const { viewer } = Route.useRouteContext();
  return (
    <>
      <TopBar title="Inicio" />
      <div className="flex flex-1 p-4">
        <EmptyState
          icon={HouseIcon}
          title={`Hola, ${viewer.name}`}
          description={`Este es el inicio de ${viewer.organizationName}. Todavía no hay nada para mostrar acá.`}
        />
      </div>
    </>
  );
}

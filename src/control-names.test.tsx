// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { describe, expect, it, vi } from "vite-plus/test";

import { getRouter } from "#/router.tsx";
import { componentsSeen, unnamedControls } from "#/test-support/unnamed-controls.ts";

// Every control has a name, or a screen reader cannot tell it. The server is
// the edge these screens are cut from: it answers what each one sets.

const member = {
  memberId: "one",
  userId: "user-2",
  name: "Rita Prueba",
  email: "rita@prueba.example.com",
  roles: ["staff"],
  active: true,
};
const server = vi.hoisted(() => ({ viewer: {}, member: {}, fails: false }));
vi.mock("#/server/account.functions.ts", () => ({
  getViewer: () =>
    server.fails ? Promise.reject(new Error("down")) : Promise.resolve(server.viewer),
}));
vi.mock("#/server/staff.functions.ts", () => ({
  getStaff: () => Promise.resolve({ ok: true, staff: [server.member] }),
  getMember: () => Promise.resolve({ ok: true, member: server.member }),
}));
vi.mock("#/server/sign-in.functions.ts", () => ({
  getSignInConfig: () => Promise.resolve({ mode: "dev" }),
  getSignIn: () =>
    Promise.resolve({
      mode: "dev",
      members: [{ userId: "user-1", name: "Ana Prueba", roles: ["admin"] }],
    }),
}));
vi.mock("#/server/with-organization.ts", () => ({}));
vi.mock("#/styles.css?url", () => ({ default: undefined }));

const agent = createAgent();

const signedIn = {
  ok: true,
  viewer: {
    userId: "user-1",
    name: "Ana Prueba",
    email: "ana@prueba.example.com",
    roles: ["admin"],
    organizationName: "Comercio Prueba",
    mustChangePassword: false,
  },
};
const signedOut = { ok: false, reason: "unauthenticated" };

/** Each screen: its path, how to reach it, and the controls it must show. */
const screens = [
  {
    screen: "the dev sign-in",
    path: "/ingresar",
    viewer: signedOut,
    shows: ["Miembro", "Ingresar"],
  },
  { screen: "the home page", path: "/", viewer: signedIn, shows: ["Comercio Prueba", "Inicio"] },
  {
    screen: "the staff",
    path: "/personal",
    viewer: signedIn,
    shows: ["Nueva persona", "Buscar persona", "Filtrar por Rol", "Rita Prueba"],
  },
  {
    screen: "one member",
    path: "/personal/one",
    route: "/personal/$memberId",
    viewer: signedIn,
    shows: ["Acciones", "Editar"],
  },
  {
    screen: "one archived member",
    path: "/personal/one",
    route: "/personal/$memberId",
    viewer: signedIn,
    member: { ...member, active: false },
    shows: ["Acciones", "Restaurar"],
  },
  {
    screen: "the password change",
    path: "/cambiar-contrasena",
    viewer: signedIn,
    shows: ["Contraseña actual", "Contraseña nueva", "Cambiar contraseña"],
  },
  {
    screen: "the page not found",
    path: "/no-existe",
    route: "/$",
    viewer: signedIn,
    shows: ["Personal", "Ir al inicio"],
  },
];

/** What the root shows when no route can. */
const fallbacks = [
  {
    screen: "the page that failed to load",
    path: "/personal",
    viewer: signedIn,
    fails: true,
    shows: ["Probar de nuevo"],
  },
];

/** Paths with no screen of their own. */
const noScreen = new Set(["/api/$", "/api/setup"]);

describe("every control has a name", () => {
  it.each([...screens, ...fallbacks])("on $screen", async ({ path, shows, ...answers }) => {
    Object.assign(server, { fails: false, member }, answers);
    const router = getRouter(createMemoryHistory({ initialEntries: [path] }));
    render(<RouterProvider router={router} />, { container: document });
    await screen.findByRole("heading", { level: 1 });

    expect(router.state.location.pathname).toBe(path);
    expect(componentsSeen(agent).map((entry) => entry.label)).toEqual(
      expect.arrayContaining(shows),
    );
    expect(await unnamedControls(agent)).toEqual([]);
  });

  it("covers every screen the app has", () => {
    const router = getRouter();
    const paths = Object.keys(router.routesByPath).filter((path) => !noScreen.has(path));

    expect(new Set(screens.map(({ path, route }) => route ?? path))).toEqual(new Set(paths));
  });
});

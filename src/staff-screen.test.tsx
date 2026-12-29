// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { Role } from "#/lib/access.ts";
import { getRouter } from "#/router.tsx";

// The staff's screens and the password page, cut from the server: the tests
// say what each call answers.

const server = vi.hoisted(() => ({
  getStaff: vi.fn(),
  getMember: vi.fn(),
  addStaffMember: vi.fn(),
  editMember: vi.fn(),
  changeMemberActive: vi.fn(),
  resetStartingPassword: vi.fn(),
}));
const account = vi.hoisted(() => ({ getViewer: vi.fn(), changePassword: vi.fn() }));
vi.mock("#/server/staff.functions.ts", () => server);
vi.mock("#/server/account.functions.ts", () => account);
vi.mock("#/server/sign-in.functions.ts", () => ({
  getSignInConfig: () => Promise.resolve({ mode: "dev" }),
}));
vi.mock("#/server/with-organization.ts", () => ({}));
vi.mock("#/styles.css?url", () => ({ default: undefined }));

const person = (memberId: string, name: string, roles: Role[], active = true) => ({
  memberId,
  userId: `user-${memberId}`,
  name,
  email: `${memberId}@prueba.example.com`,
  roles,
  active,
});
const ana = person("ana", "Ana Prueba", ["admin"]);
const rita = person("rita", "Rita Prueba", ["staff"]);
const nico = person("nico", "Nico Prueba", ["staff"], false);

const viewer = {
  userId: ana.userId,
  name: ana.name,
  email: ana.email,
  roles: ana.roles,
  organizationName: "Comercio Prueba",
  mustChangePassword: false,
};

beforeEach(() => {
  vi.resetAllMocks();
  account.getViewer.mockResolvedValue({ ok: true, viewer });
  server.getStaff.mockResolvedValue({ ok: true, staff: [ana, rita, nico] });
  server.getMember.mockResolvedValue({ ok: true, member: rita });
});

async function open(path: string) {
  const router = getRouter(createMemoryHistory({ initialEntries: [path] }));
  render(<RouterProvider router={router} />, { container: document });
  await screen.findByRole("heading", { level: 1 });
  return router;
}

const press = (name: string, role = "button") => fireEvent.click(screen.getByRole(role, { name }));
const type = (label: string, value: string) =>
  fireEvent.input(screen.getByLabelText(label), { target: { value } });
const names = () => screen.getAllByRole("link", { name: /Prueba$/ }).map((one) => one.textContent);

/** What is said under a field, by the ids it is described by. */
const under = (label: string) =>
  (screen.getByLabelText(label).getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.querySelector(`[id="${id}"]`)?.textContent ?? "")
    .join(" ");

async function choose(action: string) {
  press("Acciones");
  fireEvent.click(await screen.findByRole("menuitem", { name: action }));
}

describe("the staff's list", () => {
  it("leaves out whoever is archived until asked for", async () => {
    await open("/personal");
    expect(names()).toEqual(["Ana Prueba", "Rita Prueba"]);

    press("Filtrar por Archivados");
    fireEvent.click(await screen.findByRole("option", { name: "Incluidos" }));
    await waitFor(() => expect(names()).toContain("Nico Prueba"));
    expect(screen.getByText("Archivado")).toBeTruthy();
  });

  it("tells whoever is no admin that they have no access", async () => {
    server.getStaff.mockResolvedValue({ ok: false, reason: "forbidden" });
    await open("/personal");

    expect(screen.getByText("No tenés acceso al personal")).toBeTruthy();
  });
});

describe("a new person", () => {
  it("says what is missing under each field, and sends nothing", async () => {
    await open("/personal");
    press("Nueva persona");
    const dialog = within(await screen.findByRole("dialog"));
    type("Contraseña inicial", "corta");
    fireEvent.click(dialog.getByRole("button", { name: "Crear persona" }));

    await waitFor(() => expect(under("Nombre")).toContain("Este campo es obligatorio."));
    expect(under("Correo")).toContain("Este campo es obligatorio.");
    expect(under("Contraseña inicial")).toContain("Es muy corta.");
    expect(document.activeElement).toBe(screen.getByLabelText("Nombre"));
    expect(dialog.getByText("Elegí al menos un rol.")).toBeTruthy();
    expect(server.addStaffMember).not.toHaveBeenCalled();
  });

  it("keeps the form and says under the email that it is taken, then opens the person created", async () => {
    const router = await open("/personal");
    press("Nueva persona");
    await screen.findByRole("dialog");
    type("Nombre", "Rita Prueba");
    type("Correo", rita.email);
    type("Contraseña inicial", "una clave larga");
    press("Empleado", "checkbox");
    server.addStaffMember.mockResolvedValueOnce({ ok: false, reason: "emailTaken" });
    press("Crear persona");
    await waitFor(() => expect(under("Correo")).toContain("Ya hay una cuenta con ese correo."));

    server.addStaffMember.mockResolvedValueOnce({ ok: true, member: rita });
    press("Crear persona");
    await waitFor(() => expect(router.state.location.pathname).toBe("/personal/rita"));
    expect(server.addStaffMember).toHaveBeenLastCalledWith({
      data: {
        name: "Rita Prueba",
        email: rita.email,
        password: "una clave larga",
        roles: ["staff"],
      },
    });
  });
});

describe("a person being created", () => {
  it("cannot be left until it is known whether it was, and then opens", async () => {
    const router = await open("/personal");
    press("Nueva persona");
    await screen.findByRole("dialog");
    type("Nombre", "Rita Prueba");
    type("Correo", rita.email);
    type("Contraseña inicial", "una clave larga");
    press("Empleado", "checkbox");
    let finish = () => {};
    server.addStaffMember.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve({ ok: true, member: rita });
      }),
    );
    press("Crear persona");
    await waitFor(() => expect(server.addStaffMember).toHaveBeenCalled());
    void router.navigate({ to: "/" });
    await act(
      () =>
        new Promise((resolve) => {
          setTimeout(resolve, 50);
        }),
    );
    expect(router.state.location.pathname).toBe("/personal");
    await act(async () => finish());

    await waitFor(() => expect(router.state.location.pathname).toBe("/personal/rita"));
  });
});

describe("a person's page", () => {
  it("says why the last admin's roles cannot go, and shows the ones saved", async () => {
    server.getMember.mockResolvedValue({ ok: true, member: ana });
    await open("/personal/ana");
    press("Editar");
    await screen.findByRole("dialog");
    press("Administrador", "checkbox");
    press("Guardar cambios");
    await screen.findByText("Elegí al menos un rol.");
    expect(server.editMember).not.toHaveBeenCalled();

    server.editMember.mockResolvedValueOnce({ ok: false, reason: "lastAdmin" });
    press("Empleado", "checkbox");
    press("Guardar cambios");
    await screen.findByText("Tiene que quedar un administrador activo.");
    expect(server.editMember).toHaveBeenCalledWith({
      data: { memberId: "ana", roles: ["staff"] },
    });

    server.editMember.mockResolvedValueOnce({ ok: true });
    server.getMember.mockResolvedValue({ ok: true, member: { ...ana, roles: ["staff"] } });
    press("Guardar cambios");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("Empleado")).toBeTruthy();
  });

  it("asks before archiving, and restores at once", async () => {
    await open("/personal/rita");
    await choose("Archivar");
    expect(server.changeMemberActive).not.toHaveBeenCalled();

    server.changeMemberActive.mockResolvedValue({ ok: true });
    server.getMember.mockResolvedValue({ ok: true, member: { ...rita, active: false } });
    const question = within(await screen.findByRole("alertdialog"));
    fireEvent.click(question.getByRole("button", { name: "Archivar" }));
    await screen.findByText("Persona archivada");
    expect(server.changeMemberActive).toHaveBeenLastCalledWith({
      data: { memberId: "rita", active: false },
    });

    server.getMember.mockResolvedValue({ ok: true, member: rita });
    press("Restaurar");
    await waitFor(() => expect(screen.queryByText("Persona archivada")).toBeNull());
    expect(server.changeMemberActive).toHaveBeenLastCalledWith({
      data: { memberId: "rita", active: true },
    });
  });

  it("says in a toast that whoever is the last admin cannot be archived", async () => {
    server.changeMemberActive.mockResolvedValue({ ok: false, reason: "lastAdmin" });
    await open("/personal/rita");
    await choose("Archivar");
    const question = within(await screen.findByRole("alertdialog"));
    fireEvent.click(question.getByRole("button", { name: "Archivar" }));

    const said = await screen.findByText("Tiene que quedar un administrador activo.");
    expect(said.closest("main")).toBeNull();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("keeps a starting password that could not be sent, and assigns it on trying again", async () => {
    await open("/personal/rita");
    await choose("Asignar contraseña inicial");
    await screen.findByRole("dialog");
    type("Contraseña inicial", "una clave larga");
    server.resetStartingPassword.mockRejectedValueOnce(new Error("down"));
    press("Asignar contraseña");
    await screen.findByText("No pudimos completar la acción. Probá de nuevo.");

    server.resetStartingPassword.mockResolvedValueOnce({ ok: true });
    press("Asignar contraseña");
    await screen.findByText("Contraseña asignada");
    expect(server.resetStartingPassword).toHaveBeenLastCalledWith({
      data: { memberId: "rita", password: "una clave larga" },
    });
  });

  it("says that a person does not exist, with the way back to the list", async () => {
    server.getMember.mockResolvedValue({ ok: false, reason: "notFound" });
    await open("/personal/nadie");

    expect(screen.getByText("No encontramos a esta persona")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Volver a Personal" })).toBeTruthy();
  });
});

describe("changing one's password", () => {
  it("says what is wrong under its own field, and goes home once changed", async () => {
    const router = await open("/cambiar-contrasena");
    type("Contraseña actual", "la de antes");
    type("Contraseña nueva", "corta");
    type("Repetí la contraseña nueva", "otra");
    press("Cambiar contraseña");
    await waitFor(() => expect(under("Contraseña nueva")).toContain("Es muy corta."));
    expect(under("Repetí la contraseña nueva")).toContain("Las contraseñas no coinciden.");
    expect(account.changePassword).not.toHaveBeenCalled();

    type("Contraseña nueva", "una clave larga");
    type("Repetí la contraseña nueva", "una clave larga");
    account.changePassword.mockResolvedValueOnce({ ok: false, reason: "wrongPassword" });
    press("Cambiar contraseña");
    await waitFor(() =>
      expect(under("Contraseña actual")).toContain("No es la contraseña actual."),
    );

    account.changePassword.mockResolvedValueOnce({ ok: true });
    press("Cambiar contraseña");
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  });

  it("tells whoever still has the starting password to choose their own", async () => {
    account.getViewer.mockResolvedValue({
      ok: true,
      viewer: { ...viewer, mustChangePassword: true },
    });
    const router = await open("/");

    expect(router.state.location.pathname).toBe("/cambiar-contrasena");
    expect(screen.getByText("Elegí tu contraseña")).toBeTruthy();
  });
});

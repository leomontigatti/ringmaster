import { describe, expect, it } from "vite-plus/test";

import { navFor } from "#/components/app-nav.ts";

describe("the menu a member sees", () => {
  it("leaves the admin's screens out for anyone else", () => {
    const labels = navFor(["staff"]).flatMap((group) => group.items.map((item) => item.label));

    expect(labels).toEqual(["Inicio"]);
  });

  it("keeps them for a member who is an admin among other roles", () => {
    const administration = navFor(["staff", "admin"]).at(-1)!;

    expect(administration.items.map((item) => item.label)).toContain("Personal");
  });
});

import { HouseIcon, UserCogIcon } from "lucide-react";

import type { MenuFolder, MenuGroup, MenuPage } from "#/components/ui/sidebar.tsx";
import type { Role } from "#/lib/access.ts";

// What the menu shows, apart from how: its groups, and who sees each link.
// It only spares a member a link to a screen that has nothing for them: each
// screen's own server functions decide what they may do there. A new area
// (such as Clientes or Productos) is one more link, or a folder of its pages.

export const passwordChangePath = "/cambiar-contrasena";

const groups: { label: string; items: ((MenuPage | MenuFolder) & { adminOnly?: boolean })[] }[] = [
  { label: "General", items: [{ label: "Inicio", to: "/", icon: HouseIcon }] },
  {
    label: "Administración",
    items: [{ label: "Personal", to: "/personal", icon: UserCogIcon, adminOnly: true }],
  },
];

/** The groups and links `roles` see. */
export const navFor = (roles: readonly Role[]): MenuGroup[] =>
  groups.map(({ label, items }) => ({
    label,
    items: items.flatMap(({ adminOnly = false, ...item }) =>
      adminOnly && !roles.includes("admin") ? [] : [item],
    ),
  }));

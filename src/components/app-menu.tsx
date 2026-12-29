import { Link } from "@tanstack/react-router";
import { KeyRoundIcon, StoreIcon } from "lucide-react";

import { navFor, passwordChangePath } from "#/components/app-nav.ts";
import { useSignOut } from "#/components/sign-in-provider.tsx";
import { AccountMenu } from "#/components/ui/account-menu.tsx";
import { DropdownMenuItem } from "#/components/ui/dropdown-menu.tsx";
import { MainMenu } from "#/components/ui/sidebar.tsx";
import type { Role } from "#/lib/access.ts";

// What the app's frame shows: the member's account and the pages.

export function MemberMenu({
  viewer,
}: {
  viewer: { name: string; email: string; organizationName: string };
}) {
  const signOut = useSignOut();
  return (
    <AccountMenu
      organization={viewer.organizationName}
      icon={StoreIcon}
      member={viewer}
      onSignOut={() => void signOut()}
    >
      <DropdownMenuItem value="password" render={<Link to={passwordChangePath} />}>
        <KeyRoundIcon aria-hidden="true" />
        Cambiar contraseña
      </DropdownMenuItem>
    </AccountMenu>
  );
}

export const AppMenu = ({ roles }: { roles: readonly Role[] }) => (
  <MainMenu groups={navFor(roles)} />
);

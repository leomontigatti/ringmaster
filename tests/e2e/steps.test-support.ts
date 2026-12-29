import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { organizationName } from "./world.test-support.ts";

// Browser steps more than one spec takes. Locators go by role and accessible
// name.

/**
 * Picks `option` in a select, whose list opens in a popup outside the box, found by its label.
 */
export async function pickOption(page: Page, label: string, option: string | RegExp) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option }).click();
}

/** The account menu, under the organization's name, says that `name` is signed in. */
export async function expectSignedInAs(page: Page, name: string) {
  await page.getByRole("button", { name: organizationName }).click();
  await expect(page.getByRole("menu").getByText(name, { exact: true })).toBeVisible();
}

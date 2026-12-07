/**
 * Dragging a card with the mouse (Risk 10). dnd-kit starts a drag only after the
 * pointer moves 6px, so a single jump never starts one: press, move a little, move in
 * small steps to the target, then release.
 */
import { expect, type Locator, type Page } from "@playwright/test";

export function card(page: Page, name: string): Locator {
  // The lifted copy that follows the pointer (and stays for the drop animation) is not the card.
  return page.locator(".card:not(.lifted)").filter({ has: page.locator(".dn").getByText(name, { exact: true }) });
}

export function column(page: Page, stage: string): Locator {
  return page.getByRole("region", { name: stage, exact: true });
}

/** Drags `source` and drops it just above or below `target` (a card), or into `target` (a column's list). */
export async function drag(page: Page, source: Locator, target: Locator, where: "above" | "below" | "into" = "above") {
  const from = await source.boundingBox();
  if (!from) throw new Error("the card to drag isn't on screen");
  const startX = from.x + from.width / 2;
  const startY = from.y + Math.min(24, from.height / 2);
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 4, startY + 4, { steps: 2 });
  await page.mouse.move(startX + 12, startY + 12, { steps: 3 });
  await expect(page.locator(".card.lifted")).toBeVisible();
  const to = await target.boundingBox();
  if (!to) throw new Error("the drop target isn't on screen");
  const x = to.x + to.width / 2;
  const y = where === "into" ? to.y + to.height - 10 : where === "above" ? to.y + 8 : to.y + to.height - 8;
  await page.mouse.move(x, y, { steps: 20 });
  await page.mouse.move(x, y + 1, { steps: 2 });
  await page.mouse.up();
  await expect(page.locator(".card.lifted")).toHaveCount(0);
}

/**
 * Picks `source` up with Space, ready for the arrow keys. dnd-kit's keyboard sensor starts
 * listening for keys in a setTimeout after the drag starts, and the lifted copy is drawn
 * before that, so a key pressed as soon as it shows can be lost (6 of 30 runs). A timer
 * set after the lifted copy shows runs after dnd-kit's, so wait for one.
 */
export async function pickUp(page: Page, source: Locator) {
  await source.focus();
  await page.keyboard.press("Space");
  await expect(page.locator(".card.lifted")).toBeVisible();
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
}

export async function cardNames(list: Locator): Promise<string[]> {
  return list.locator(".card:not(.lifted) .dn").allInnerTexts();
}

/**
 * Success criterion 4 at scale: a column with more than 50 cards draws 50, with
 * "Show more" (Concern 5, amended). A card dropped just below the last one drawn
 * must stay on screen where it was dropped, not vanish behind "Show more".
 */
import { API, test, expect, resetData } from "./fixtures";
import { card, cardNames, column, drag } from "./drag";
import { CARDS_PER_STEP } from "../frontend/src/pages/pipeline/Board";

const EXTRA = 55;

test.beforeAll(async ({ request }) => {
  await resetData(request);
  const orgs = await (await request.get(`${API}/api/organizations?page_size=1`)).json();
  for (let i = 1; i <= EXTRA; i++) {
    const response = await request.post(`${API}/api/deals`, {
      data: {
        name: `Bulk deal ${String(i).padStart(2, "0")}`,
        organization_id: orgs.items[0].id,
        value_cents: 100000,
        stage: "qualified",
      },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
  }
});

// Tall enough for 50 cards in a column, so the drop target is on screen.
test.use({ viewport: { width: 1440, height: 9000 } });

test("a card dropped below the last card drawn stays on screen, in that place", async ({ page }) => {
  await page.goto("/pipeline");
  const qualified = column(page, "Qualified");
  await expect(qualified.getByRole("button", { name: /Show [0-9,]+ more/ })).toBeVisible();
  const shown = await cardNames(qualified);
  expect(shown).toHaveLength(CARDS_PER_STEP);
  const lastShown = shown[shown.length - 1];

  // Down its own column first, then sideways into Qualified, level with the lower half
  // of the last card drawn: the way a person drops a card at the foot of a long column.
  const source = await card(page, "Fleet tracking pilot").boundingBox();
  const target = await card(page, lastShown).boundingBox();
  if (!source || !target) throw new Error("the cards aren't on screen");
  const x = source.x + source.width / 2;
  const y = source.y + 24;
  const footY = target.y + target.height - 12;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 4, y + 4, { steps: 2 });
  await page.mouse.move(x + 12, y + 12, { steps: 3 });
  await expect(page.locator(".card.lifted")).toBeVisible();
  await page.mouse.move(x, footY, { steps: 30 });
  await page.mouse.move(target.x + target.width / 2, footY, { steps: 20 });
  await page.mouse.move(target.x + target.width / 2, footY + 1, { steps: 2 });

  // Over the column it's drawn there, even past the 50 cards a column draws. Without
  // that, it vanished behind "Show more" and its place on the board couldn't be seen.
  const placeholder = qualified.locator(".card.placeholder", { hasText: "Fleet tracking pilot" });
  await expect(placeholder).toBeVisible();
  // Then just below the last card, where the board shows it will land, and drop.
  const below = target.y + target.height + 40;
  await page.mouse.move(target.x + target.width / 2, below, { steps: 10 });
  await page.mouse.move(target.x + target.width / 2, below + 1, { steps: 2 });
  await page.mouse.up();
  await expect(page.locator(".card.lifted")).toHaveCount(0);

  await expect(qualified.locator(".card", { hasText: "Fleet tracking pilot" })).toBeVisible();
  await expect.poll(() => cardNames(qualified)).toEqual([...shown, "Fleet tracking pilot"]);
  await page.waitForLoadState("networkidle");

  // The server kept it in the same place: right after the card it was dropped below.
  await page.reload();
  await column(page, "Qualified")
    .getByRole("button", { name: /Show [0-9,]+ more/ })
    .click();
  const after = await cardNames(column(page, "Qualified"));
  expect(after[after.indexOf(lastShown) + 1]).toBe("Fleet tracking pilot");
});

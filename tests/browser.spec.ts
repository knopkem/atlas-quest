import { expect, test } from '@playwright/test';

test('both generated OSM maps render, run solo rounds, and accept voxel damage', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/?map=leipzig-center');
  await expect(page.locator('#loading-screen')).toBeHidden({ timeout: 90_000 });
  await expect(page.locator('#error-panel')).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => window.__atlasSession?.snapshot().drawCalls ?? 0), { timeout: 60_000 })
    .toBeGreaterThan(0);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'test-results/leipzig-menu.png' });

  await page.selectOption('#map-select', 'prague-old-town');
  await expect
    .poll(() => page.evaluate(() => window.__atlasSession?.snapshot().mapId), { timeout: 90_000 })
    .toBe('prague-old-town');
  await expect(page.locator('#loading-screen')).toBeHidden({ timeout: 90_000 });
  await page.waitForTimeout(1500);

  await page.click('[data-difficulty="medium"]');
  await expect(page.locator('#menu')).toBeVisible();
  await expect(page.locator('#play-summary')).toContainText('Medium · Prague Old Town');
  await expect(page.locator('#play-button')).toBeEnabled();
  await page.click('#play-button');
  await expect(page.locator('#top-hud')).toBeVisible();
  const before = await page.evaluate(() => window.__atlasSession!.snapshot());
  await page.evaluate(() => window.__atlasSession!.testDrive(1));
  const afterMove = await page.evaluate(() => window.__atlasSession!.snapshot());
  expect(
    Math.hypot(afterMove.player.x - before.player.x, afterMove.player.z - before.player.z),
  ).toBeGreaterThan(0.15);

  const changed = await page.evaluate(() => window.__atlasSession!.testBlastAtNearestBuilding());
  expect(changed).toBe(true);
  await page.waitForTimeout(1500);
  const afterBlast = await page.evaluate(() => window.__atlasSession!.snapshot());
  expect(afterBlast.voxelizedBuildings).toBeGreaterThan(0);
  await page.keyboard.press('KeyR');
  await page.keyboard.press('KeyT');
  await page.keyboard.press('KeyN');
  await page.waitForTimeout(500);
  await expect(page.locator('#night-button')).toBeHidden();
  await expect(page.locator('#weather-label')).not.toContainText('Day');
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause-panel')).toBeVisible();
  await page.click('#resume-button');
  await expect(page.locator('#pause-panel')).toBeHidden();
  await page.screenshot({ path: 'test-results/prague-game.png' });

  expect(errors).toEqual([]);
});

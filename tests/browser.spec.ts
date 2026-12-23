import { expect, test } from '@playwright/test';
import type { RenderFrame } from '../packages/renderer/src/index';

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

test('camera-aligned cutouts reveal the player through a tall building', async ({ page }) => {
  await page.goto('/?map=leipzig-center');
  await expect(page.locator('#loading-screen')).toBeHidden({ timeout: 90_000 });
  await page.click('#play-button');
  await page.mouse.move(640, 400);
  await expect
    .poll(() => page.evaluate(() => window.__atlasSession?.snapshot().drawCalls ?? 0), { timeout: 60_000 })
    .toBeGreaterThan(0);

  const result = await page.evaluate(() => {
    const session = window.__atlasSession!;
    const game = session.game!;
    const internals = session as unknown as {
      raf: number;
      cameraTarget: [number, number, number];
      cameraYaw: number;
      desiredYaw: number;
      buildFrame: () => RenderFrame;
    };
    cancelAnimationFrame(internals.raf);

    const building = session.world.buildings
      .filter(
        (candidate) =>
          candidate.maxHeight >= 15 &&
          candidate.nx >= 10 &&
          candidate.nz >= 10 &&
          candidate.nx <= 45 &&
          candidate.nz <= 45 &&
          Math.abs(candidate.sin) < 0.08,
      )
      .sort(
        (a, b) =>
          Math.hypot(a.originX - game.player.x, a.originZ - game.player.z) -
          Math.hypot(b.originX - game.player.x, b.originZ - game.player.z),
      )[0];
    if (!building) throw new Error('No suitable occlusion-test building');

    // With yaw zero the camera is south of the tank, so this building is directly in between.
    game.player.x = building.originX;
    game.player.z = building.originZ - building.nz * 0.5 - 4;
    game.player.y = session.world.terrain.height(game.player.x, game.player.z);
    game.player.heading = 0;
    game.player.updateMatrices();
    internals.cameraTarget = [game.player.x, game.player.y, game.player.z];
    internals.cameraYaw = 0;
    internals.desiredYaw = 0;
    const frame = internals.buildFrame();
    for (let index = 0; index < 5; index++) session.renderer.render(frame);

    const capture = (nextFrame: RenderFrame): Uint8ClampedArray => {
      session.renderer.render(nextFrame);
      const source = session.renderer.canvas;
      const canvas = document.createElement('canvas');
      canvas.width = source.width;
      canvas.height = source.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(source, 0, 0);
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const withoutPlayer: RenderFrame = {
      ...frame,
      models: frame.models.filter((item) => !item.model.endsWith('0')),
    };
    const visible = capture(frame);
    const visibleWithoutPlayer = capture(withoutPlayer);
    const occluded = capture({ ...frame, bubbles: [] });
    const occludedWithoutPlayer = capture({ ...withoutPlayer, bubbles: [] });

    const point = session.renderer.project([game.player.x, game.player.y + 1.2, game.player.z]);
    const ratio = session.renderer.canvas.width / session.renderer.canvas.clientWidth;
    const difference = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => {
      let changed = 0;
      for (let y = -8; y <= 8; y++) {
        for (let x = -8; x <= 8; x++) {
          const px = Math.round((point[0] + x) * ratio);
          const py = Math.round((point[1] + y) * ratio);
          const offset = (py * session.renderer.canvas.width + px) * 4;
          if (
            Math.abs(a[offset]! - b[offset]!) +
              Math.abs(a[offset + 1]! - b[offset + 1]!) +
              Math.abs(a[offset + 2]! - b[offset + 2]!) >
            30
          )
            changed++;
        }
      }
      return changed;
    };
    return {
      buildingId: building.id,
      cutout: difference(visible, occluded),
      visibleTank: difference(visible, visibleWithoutPlayer),
      hiddenTank: difference(occluded, occludedWithoutPlayer),
    };
  });

  expect(result.cutout, `building ${result.buildingId} should open around the tank`).toBeGreaterThan(150);
  expect(result.visibleTank).toBeGreaterThan(80);
  expect(result.hiddenTank).toBeLessThan(20);
});

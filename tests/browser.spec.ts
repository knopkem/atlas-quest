import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { startStaticServer, type StaticServerHandle } from '../tools/static-server.mjs';

let staticServer: StaticServerHandle;

test.beforeAll(async () => {
  // Build production bundle, assemble release/atlas-quest.zip and extract the exact archive to serve.
  execFileSync('node', ['tools/release.mjs'], { cwd: process.cwd(), stdio: 'pipe' });
  staticServer = await startStaticServer({
    root: join(process.cwd(), '.cache', 'release-extracted'),
    mount: '/itch/deep/nested/',
    port: 0,
  });
});

test.afterAll(async () => {
  await staticServer?.close();
});

function baseUrl(): string {
  return staticServer.baseUrl;
}

async function trackOfflineAndErrors(page: Page): Promise<{ external: string[]; errors: string[] }> {
  const external: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith(baseUrl()) || url.startsWith('data:') || url.startsWith('blob:')) {
      await route.continue();
    } else {
      external.push(url);
      await route.abort('internetdisconnected');
    }
  });
  return { external, errors };
}

async function openHome(page: Page): Promise<void> {
  await page.goto(baseUrl());
  await expect(page.locator('#screen-home')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#error-panel')).toBeHidden();
  await expect
    .poll(() => page.evaluate<number>(() => window.__atlasSession?.view?.snapshotInfo.drawCalls ?? 0), {
      timeout: 60_000,
    })
    .toBeGreaterThan(0);
}

async function startSeededTour(page: Page, seed: string): Promise<void> {
  const input = page.locator('#tour-seed-input');
  if (!(await input.isVisible())) await page.locator('.seed-details summary').click();
  await input.fill(seed);
  await page.locator('#btn-seed-tour').click();
  await expect(page.locator('#screen-quiz')).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('.choice-button').first()).toBeEnabled();
}

async function correctChoiceId(page: Page): Promise<string> {
  return page.evaluate(() => window.__atlasSession!.activeTour!.round!.correctChoiceId);
}

test('release ZIP works under nested relative path offline with zero external requests', async ({ page }) => {
  const { external, errors } = await trackOfflineAndErrors(page);
  await openHome(page);

  const absoluteAssets = await page.evaluate(() =>
    Array.from(document.querySelectorAll('script[src], link[href]'))
      .map((n) => n.getAttribute('src') || n.getAttribute('href') || '')
      .filter((p) => p.startsWith('/') || p.startsWith('http')),
  );
  expect(absoluteAssets).toEqual([]);

  await expect(
    page.locator('#top-hud, #play-button, [data-difficulty], #weather-button, #smoke-label'),
  ).toHaveCount(0);
  const visibleText = await page.locator('body').innerText();
  expect(visibleText).not.toMatch(
    /\b(tank|tanks|armour|armor|turret|projectile|smoke screen|damage dealt|destroyed)\b/i,
  );
  expect(existsSync(join(process.cwd(), 'packages', 'gameplay'))).toBe(false);

  await page.click('#btn-settings');
  await page.click('#btn-fullscreen');
  await page.waitForTimeout(200);
  await page.click('#btn-settings-close');

  await page.click('#btn-about');
  await expect(page.locator('#panel-about')).toBeVisible();
  await expect(page.locator('#panel-about')).toContainText('How a Grand Tour round works');
  await expect(page.locator('#panel-about')).toContainText('OpenStreetMap');
  await page.keyboard.press('Escape');
  await expect(page.locator('#panel-about')).toBeHidden();

  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('completes a full 10-round tour via hints, retry, reveal and keyboard paths, then reviews without a new tour', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { external, errors } = await trackOfflineAndErrors(page);
  await openHome(page);

  // 5 answer choices are the fixed default (no choice-count setting in Settings UI).
  await page.click('#btn-settings');
  await expect(page.locator('#setting-choice-count')).toHaveCount(0);
  await page.click('#btn-settings-close');

  await startSeededTour(page, 'atlas-e2e-main');
  expect(await page.locator('.choice-button').count()).toBe(5);
  await expect(page.locator('#quiz-round')).toContainText('Round 1 / 10');
  expect(await page.evaluate(() => window.__atlasSession!.view!.labelsVisible)).toBe(false);

  // Horizontal orbit direction: dragging right moves foreground scene content to the right.
  const orbitShift = await page.evaluate(() => {
    const app = window.__atlasSession!;
    const v = app.view!;
    const target = v.snapshotInfo.cameraTarget;
    // Point in front of target toward camera ground direction so foreground shift is measurable.
    const yaw = v.snapshotInfo.cameraYaw;
    const point: [number, number, number] = [
      target[0] + Math.sin(yaw) * 80,
      target[1] + 10,
      target[2] + Math.cos(yaw) * 80,
    ];
    const [beforeX] = v.renderer.project(point);
    return { point, beforeX };
  });
  await page.mouse.move(600, 360);
  await page.mouse.down();
  await page.mouse.move(740, 360, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const afterOrbitX = await page.evaluate(
    (p) => window.__atlasSession!.view!.renderer.project(p)[0],
    orbitShift.point,
  );
  expect(afterOrbitX).toBeGreaterThan(orbitShift.beforeX + 20);

  // Hints: description-derived detail -> specific description clue -> eliminate two incorrect choices.
  await page.click('#btn-hint');
  await expect(page.locator('#hint-feedback')).toBeVisible();
  const h1Text = (await page.locator('#hint-feedback').textContent()) ?? '';
  expect(h1Text).toMatch(/description|detail/i);
  await page.click('#btn-hint');
  await expect(page.locator('#hint-feedback')).toBeVisible();
  const h2Text = (await page.locator('#hint-feedback').textContent()) ?? '';
  expect(h2Text.length).toBeGreaterThan(20);
  expect(h2Text).not.toBe(h1Text);
  await page.click('#btn-hint');
  await expect(page.locator('#btn-hint')).toBeDisabled();
  expect(await page.evaluate(() => window.__atlasSession!.snapshot().tour!.eliminatedChoiceIds.length)).toBe(
    2,
  );

  // Assisted first-attempt correct = 60 points and unlocks postcard.
  const r1Correct = await correctChoiceId(page);
  await page.locator(`.choice-button[data-choice-id="${r1Correct}"]`).click();
  await expect(page.locator('#fact-card')).toBeVisible();
  await expect(page.locator('#fact-outcome')).toContainText('+60 points');
  await expect(page.locator('#fact-outcome')).toContainText('✓');
  await expect(page.locator('#fact-title')).not.toBeEmpty();
  await expect(page.locator('#fact-summary')).not.toBeEmpty();
  await expect(page.locator('#fact-fact-text')).not.toBeEmpty();
  expect(await page.locator('#fact-sources a').count()).toBeGreaterThan(0);
  await expect(page.locator('#fact-postcard-badge')).toBeVisible();
  await page.click('#btn-fact-continue');
  await expect(page.locator('#quiz-round')).toContainText('Round 2 / 10', { timeout: 90_000 });

  // Round 2: miss once -> clear explanation and eliminated choice -> retry correct = 40.
  const r2 = await page.evaluate(() => {
    const rc = window.__atlasSession!.activeTour!.round!;
    return { correct: rc.correctChoiceId, wrong: rc.choices.find((c) => c.id !== rc.correctChoiceId)!.id };
  });
  await page.locator(`.choice-button[data-choice-id="${r2.wrong}"]`).click();
  await expect(page.locator('#fact-card')).toBeHidden();
  await expect(page.locator('#quiz-feedback')).toContainText('incorrect');
  await expect(page.locator('#quiz-feedback')).toContainText('ruled out');
  await expect(page.locator('.choice-button:not(:disabled)')).toHaveCount(4);
  await page.locator(`.choice-button[data-choice-id="${r2.correct}"]`).click();
  await expect(page.locator('#fact-card')).toBeVisible();
  await expect(page.locator('#fact-outcome')).toContainText('+40 points');
  await page.click('#btn-fact-continue');
  await expect(page.locator('#quiz-round')).toContainText('Round 3 / 10', { timeout: 90_000 });

  // Round 3: two misses -> revealed, 0 points, added to review list. Escape closes card without hard-locking tour.
  const r3 = await page.evaluate(() => {
    const rc = window.__atlasSession!.activeTour!.round!;
    const wrongs = rc.choices.filter((c) => c.id !== rc.correctChoiceId).map((c) => c.id);
    return { correct: rc.correctChoiceId, wrong1: wrongs[0]!, wrong2: wrongs[1]!, landmarkId: rc.target.id };
  });
  await page.locator(`.choice-button[data-choice-id="${r3.wrong1}"]`).click();
  await page.locator(`.choice-button[data-choice-id="${r3.wrong2}"]`).click();
  await expect(page.locator('#fact-card')).toBeVisible();
  await expect(page.locator('#fact-outcome')).toContainText('Answer revealed');
  await expect(page.locator('#fact-outcome')).toContainText('review list');
  expect(await page.evaluate(() => window.__atlasSession!.snapshot().journal.reviewIds)).toContain(
    r3.landmarkId,
  );

  await page.keyboard.press('Escape');
  await expect(page.locator('#fact-card')).toBeHidden();
  await expect(page.locator('#btn-quiz-continue')).toBeVisible();
  await page.click('#btn-quiz-continue');
  await expect(page.locator('#quiz-round')).toContainText('Round 4 / 10', { timeout: 90_000 });

  // Rounds 4..10: correct first try via number keys 1–5 -> 100 points each.
  for (let roundNumber = 4; roundNumber <= 10; roundNumber++) {
    const index = await page.evaluate(() => {
      const rc = window.__atlasSession!.activeTour!.round!;
      return rc.choices.findIndex((c) => c.id === rc.correctChoiceId);
    });
    await page.keyboard.press(String(index + 1));
    await expect(page.locator('#fact-card')).toBeVisible();
    await expect(page.locator('#fact-outcome')).toContainText('+100 points');
    await page.click('#btn-fact-continue');
    if (roundNumber < 10) {
      await expect(page.locator('#quiz-round')).toContainText(`Round ${roundNumber + 1} / 10`, {
        timeout: 90_000,
      });
    }
  }

  // Total = 60 + 40 + 0 + 7*100 = 800; first-attempt unassisted = 7/10.
  await expect(page.locator('#screen-summary')).toBeVisible();
  await expect(page.locator('#summary-score')).toHaveText('800 points');
  await expect(page.locator('#summary-first-attempt')).toContainText('7 / 10');
  await expect(page.locator('#summary-route li')).toHaveCount(10);
  await expect(page.locator('#btn-summary-review')).toBeVisible();

  await page.click('#btn-summary-home');
  await expect(page.locator('#screen-home')).toBeVisible();
  await page.click('#btn-journal');
  await expect(page.locator('#panel-journal')).toBeVisible();
  const reviewRow = page.locator(
    `#journal-review-list .review-item[data-landmarkId="${r3.landmarkId}"], #journal-review-list .review-item[data-landmark-id="${r3.landmarkId}"]`,
  );
  await expect(reviewRow).toHaveCount(1);

  // Review a missed landmark directly from Journal without starting any tour.
  await reviewRow.locator('button', { hasText: 'Review fact card' }).click();
  await expect(page.locator('#fact-card')).toBeVisible();
  const stateWhileReviewing = await page.evaluate(() => window.__atlasSession!.snapshot());
  expect(stateWhileReviewing.tour).toBeNull();
  expect(stateWhileReviewing.screen).toBe('home');
  await page.click('#btn-fact-close');
  await expect(page.locator('#panel-journal')).toBeVisible();

  // Reopen same missed landmark in City Explorer straight from Journal.
  await reviewRow.locator('button', { hasText: 'Open in Explorer' }).click();
  await expect(page.locator('#screen-explorer')).toBeVisible({ timeout: 90_000 });
  expect(await page.evaluate(() => window.__atlasSession!.view!.mode)).toBe('explorer');

  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('quiz reference photo crossfades in, resolves for ~3 seconds and fades out offline', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const { external, errors } = await trackOfflineAndErrors(page);
  await openHome(page);
  await startSeededTour(page, 'photo-blend-e2e');

  await expect(page.locator('#btn-quiz-photo-toggle')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.__atlasSession!.snapshot().settings.photoBlendEnabled)).toBe(true);

  // Wait until the photo overlay reaches its full-resolution hold window.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const pb = window.__atlasSession!.snapshot().photoBlend;
          return Boolean(pb && pb.visible && pb.phase === 'resolve' && pb.opacity > 0.99);
        }),
      { timeout: 30_000, intervals: [100, 200, 250] },
    )
    .toBe(true);

  const atResolve = await page.evaluate(() => {
    const img = document.getElementById('quiz-photo-image') as HTMLImageElement;
    const overlay = document.getElementById('quiz-photo-overlay')!;
    return {
      remaining: window.__atlasSession!.snapshot().photoBlend!.remainingSeconds,
      naturalWidth: img.naturalWidth,
      src: img.src,
      credit: document.getElementById('quiz-photo-credit')!.textContent,
      pointerEvents: getComputedStyle(overlay).pointerEvents,
    };
  });
  expect(atResolve.remaining).toBeGreaterThan(1.2);
  expect(atResolve.remaining).toBeLessThanOrEqual(3.0);
  expect(atResolve.naturalWidth).toBeGreaterThan(100);
  expect(atResolve.src.startsWith('blob:')).toBe(true);
  expect(atResolve.credit.length).toBeGreaterThan(3);
  expect(atResolve.pointerEvents).toBe('none');

  // 2 s later either still resolved or just beginning fade-out after the ~3 s hold.
  await page.waitForTimeout(2000);
  const stillResolved = await page.evaluate(() => {
    const pb = window.__atlasSession!.snapshot().photoBlend!;
    return { phase: pb.phase, opacity: pb.opacity };
  });
  expect(['resolve', 'fade-out']).toContain(stillResolved.phase);
  if (stillResolved.phase === 'resolve') expect(stillResolved.opacity).toBeGreaterThan(0.99);

  await page.screenshot({ path: 'test-results/quiz-photo-blend.png' });

  // Toggle button switches auto photo blend off and hides the overlay immediately.
  await page.click('#btn-quiz-photo-toggle');
  await expect(page.locator('#btn-quiz-photo-toggle')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#quiz-photo-overlay')).toBeHidden();

  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('reduced motion vs auto-orbit, daily seed reproducibility and reload resume with 5 choices', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const { external, errors } = await trackOfflineAndErrors(page);
  await openHome(page);

  // Reduced motion and default 5 choices.
  await page.click('#btn-settings');
  await page.check('#setting-reduced-motion');
  await page.click('#btn-settings-close');
  await startSeededTour(page, 'five-reduced');
  expect(await page.locator('.choice-button').count()).toBe(5);
  expect(await page.evaluate(() => document.documentElement.dataset.reducedMotion)).toBe('true');
  const yawA = await page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.cameraYaw);
  await page.waitForTimeout(700);
  const yawB = await page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.cameraYaw);
  expect(Math.abs(yawB - yawA)).toBeLessThan(0.002);

  // Turn reduced motion off at runtime -> automatic quiz orbit advances yaw.
  await page.evaluate(() => {
    const app = window.__atlasSession!;
    app.journal.updateSettings({ reducedMotion: false });
    app.view!.setReducedMotion(false);
  });
  await page.waitForTimeout(200);
  const orbitA = await page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.cameraYaw);
  await page.waitForTimeout(800);
  const orbitB = await page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.cameraYaw);
  expect(Math.abs(orbitB - orbitA)).toBeGreaterThan(0.01);

  // Answer round 1 unassisted (100 pts), advance to round 2, reload page and Continue Tour.
  const rc = await correctChoiceId(page);
  await page.locator(`.choice-button[data-choice-id="${rc}"]`).click();
  await expect(page.locator('#fact-card')).toBeVisible();
  await page.click('#btn-fact-continue');
  await expect(page.locator('#quiz-round')).toContainText('Round 2 / 10', { timeout: 90_000 });
  const planBeforeReload = await page.evaluate(() =>
    window.__atlasSession!.activeTour!.plan.rounds.map((r) => r.landmarkId),
  );

  await page.reload();
  await expect(page.locator('#screen-home')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#btn-continue-tour')).toBeVisible();
  await expect(page.locator('#btn-continue-tour')).toContainText('Round 2');
  await page.click('#btn-continue-tour');
  await expect(page.locator('#screen-quiz')).toBeVisible({ timeout: 90_000 });
  const afterResume = await page.evaluate(() => ({
    round: window.__atlasSession!.snapshot().tour!.round,
    score: window.__atlasSession!.snapshot().tour!.score,
    plan: window.__atlasSession!.activeTour!.plan.rounds.map((r) => r.landmarkId),
  }));
  expect(afterResume.round).toBe(2);
  expect(afterResume.score).toBe(100);
  expect(afterResume.plan).toEqual(planBeforeReload);

  // Daily tour seed is reproducible across two starts on the same UTC day.
  await page.keyboard.press('Escape');
  await page.click('#btn-pause-home');
  await expect(page.locator('#screen-home')).toBeVisible();
  await page.click('#btn-daily-tour');
  await expect(page.locator('#screen-quiz')).toBeVisible({ timeout: 90_000 });
  const daily1 = await page.evaluate(() => ({
    mode: window.__atlasSession!.snapshot().tour!.mode,
    ids: window.__atlasSession!.activeTour!.plan.rounds.map((r) => r.landmarkId),
  }));
  expect(daily1.mode).toBe('daily');
  await page.keyboard.press('Escape');
  await page.click('#btn-pause-home');
  await page.click('#btn-daily-tour');
  await expect(page.locator('#screen-quiz')).toBeVisible({ timeout: 90_000 });
  const daily2 = await page.evaluate(() =>
    window.__atlasSession!.activeTour!.plan.rounds.map((r) => r.landmarkId),
  );
  expect(daily2).toEqual(daily1.ids);

  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('recovers from corrupt localStorage and migrates legacy v1 journal safely', async ({ page }) => {
  await openHome(page);
  await page.evaluate(() => localStorage.setItem('atlas-quest:journal', '{not-valid-json'));
  await page.reload();
  await expect(page.locator('#screen-home')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#error-panel')).toBeHidden();
  expect(await page.evaluate(() => window.__atlasSession!.snapshot().journal.version)).toBe(2);

  await page.evaluate(() => {
    localStorage.setItem(
      'atlas-quest:journal',
      JSON.stringify({
        version: 1,
        landmarks: { 'brandenburg-gate': { unlocked: true, bestScore: 80 } },
        reviewQueue: ['brandenburg-gate'],
        settings: { choiceCount: 99 },
      }),
    );
  });
  await page.reload();
  await expect(page.locator('#screen-home')).toBeVisible({ timeout: 60_000 });
  const migrated = await page.evaluate(() => ({
    journal: window.__atlasSession!.snapshot().journal,
    settings: window.__atlasSession!.snapshot().settings,
  }));
  expect(migrated.journal.version).toBe(2);
  expect(migrated.journal.postcardsUnlocked).toBeGreaterThanOrEqual(1);
  expect(migrated.settings.choiceCount).toBe(5);
});

test('City Explorer labels, picking, toggles and repeated city switches stay leak- and error-free', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const { external, errors } = await trackOfflineAndErrors(page);
  await openHome(page);

  await page.click('#btn-explorer');
  await expect(page.locator('#screen-explorer')).toBeVisible({ timeout: 90_000 });
  await page.selectOption('#explorer-city-select', 'berlin-mitte');
  await expect
    .poll(() => page.evaluate(() => window.__atlasSession!.snapshot().cityId), { timeout: 90_000 })
    .toBe('berlin-mitte');
  await expect(page.locator('#screen-explorer')).toBeVisible();

  expect(await page.evaluate(() => window.__atlasSession!.view!.labelsVisible)).toBe(true);
  await expect
    .poll(() => page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.visibleLabels.length))
    .toBeGreaterThan(0);

  // Local names toggle changes rendered label strings to German names.
  const namesEnglish = await page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.visibleLabelTexts);
  await page.click('#btn-toggle-local-names');
  await expect
    .poll(() => page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.visibleLabelTexts))
    .not.toEqual(namesEnglish);
  await page.click('#btn-toggle-local-names');

  // Labels/minimap toggles are removed from Explorer UI; only local names switch remains.
  await expect(page.locator('#btn-toggle-labels, #btn-toggle-minimap')).toHaveCount(0);
  await expect(page.locator('#btn-toggle-local-names')).toBeVisible();

  const mapInfo = await page.evaluate(() => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const size = Math.round(Math.max(110, Math.min(180, Math.min(width, height) * 0.2)));
    const wb = window.__atlasSession!.view!.city.worldBounds;
    return { x: width - size - 16, y: height - size - 16, size, wb };
  });
  const mapWorld = (u: number, v: number) => ({
    x: mapInfo.wb.minX + u * (mapInfo.wb.maxX - mapInfo.wb.minX),
    z: mapInfo.wb.minZ + v * (mapInfo.wb.maxZ - mapInfo.wb.minZ),
  });
  // Click on minimap at (0.30, 0.35) -> camera target approaches that world point without opening fact card.
  const clickTarget = mapWorld(0.3, 0.35);
  await page.mouse.click(mapInfo.x + mapInfo.size * 0.3, mapInfo.y + mapInfo.size * 0.35);
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const t = window.__atlasSession!.view!.snapshotInfo.cameraTarget;
          return { x: t[0], z: t[2], fact: window.__atlasSession!.snapshot().factCardOpen };
        }),
      { timeout: 15_000 },
    )
    .toEqual(expect.objectContaining({ fact: false }));
  await expect
    .poll(
      async () => {
        const t = await page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.cameraTarget);
        return Math.hypot(t[0] - clickTarget.x, t[2] - clickTarget.z);
      },
      { timeout: 15_000 },
    )
    .toBeLessThan(4);

  // Drag on minimap from (0.5, 0.5) to (0.72, 0.66) maps continuously to world position.
  const dragTarget = mapWorld(0.72, 0.66);
  await page.mouse.move(mapInfo.x + mapInfo.size * 0.5, mapInfo.y + mapInfo.size * 0.5);
  await page.mouse.down();
  for (let step = 1; step <= 8; step++) {
    const u = 0.5 + ((0.72 - 0.5) * step) / 8;
    const v = 0.5 + ((0.66 - 0.5) * step) / 8;
    await page.mouse.move(mapInfo.x + mapInfo.size * u, mapInfo.y + mapInfo.size * v);
    await page.waitForTimeout(35);
  }
  await page.mouse.up();
  await expect
    .poll(
      async () => {
        const t = await page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.cameraTarget);
        return Math.hypot(t[0] - dragTarget.x, t[2] - dragTarget.z);
      },
      { timeout: 15_000 },
    )
    .toBeLessThan(4);
  expect(await page.evaluate(() => window.__atlasSession!.snapshot().factCardOpen)).toBe(false);
  await page.click('#btn-reset-view');

  // On-screen altitude buttons are intentionally removed; keyboard altitude remains available.
  await expect(page.locator('#btn-alt-up, #btn-alt-down')).toHaveCount(0);
  const altBefore = await page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.cameraTarget[1]);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.down('Space');
  await page.waitForTimeout(350);
  await page.keyboard.up('Space');
  const altAfter = await page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.cameraTarget[1]);
  expect(altAfter).toBeGreaterThan(altBefore);

  // Open a landmark from the accessible landmark list -> right-docked non-modal card opens.
  const firstListItem = page.locator('#explorer-landmark-list .explorer-landmark-item').first();
  const expectedName = await firstListItem.textContent();
  await firstListItem.click();
  await expect(page.locator('#fact-card')).toBeVisible();
  await expect(page.locator('#fact-card')).toHaveClass(/docked-right/);
  await expect(page.locator('#fact-card')).toHaveAttribute('aria-modal', 'false');
  expect((await page.locator('#fact-title').textContent())?.length).toBeGreaterThan(2);
  const dockBox = await page.locator('#fact-card').boundingBox();
  const vpWidth = page.viewportSize()!.width;
  expect(dockBox).not.toBeNull();
  expect(dockBox!.x).toBeGreaterThan(vpWidth * 0.5);
  expect(dockBox!.x + dockBox!.width).toBeLessThanOrEqual(vpWidth);

  // Without closing the card: orbit the 3D view and click another landmark in the list to swap the card.
  const yawBeforeDrag = await page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.cameraYaw);
  await page.mouse.move(Math.round(vpWidth * 0.45), 320);
  await page.mouse.down();
  await page.mouse.move(Math.round(vpWidth * 0.45) + 90, 320, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(() => page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.cameraYaw))
    .not.toBe(yawBeforeDrag);
  await expect(page.locator('#fact-card')).toBeVisible();
  const secondListItem = page.locator('#explorer-landmark-list .explorer-landmark-item').nth(1);
  const secondText = (await secondListItem.textContent())?.replace(/^★ /, '') ?? '';
  await secondListItem.click();
  await expect(page.locator('#fact-title')).toHaveText(secondText);
  await expect(page.locator('#fact-card')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.locator('#fact-card')).toBeHidden();
  await page.click('#btn-reset-view');
  void expectedName;

  // Click an on-canvas landmark label pill -> label picking opens its fact card.
  await expect
    .poll(() => page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.visibleLabels.length), {
      timeout: 20_000,
    })
    .toBeGreaterThan(0);
  const targetLabel = await page.evaluate(() => {
    const app = window.__atlasSession!;
    const byId = app.view!.snapshotInfo.visibleLabels.map((id) => ({
      id,
      ...(() => {
        const lm = app.landmarks.get(id)!;
        const [px, py] = app.view!.renderer.project([lm.labelAnchor.x, lm.labelAnchor.y, lm.labelAnchor.z]);
        return { name: lm.name, px, py };
      })(),
    }));
    return (
      byId.find(
        (l) => l.px > 400 && l.px < window.innerWidth - 40 && l.py > 90 && l.py < window.innerHeight - 80,
      ) ?? byId[0]!
    );
  });
  await page.mouse.click(targetLabel.px, targetLabel.py - 10);
  await expect(page.locator('#fact-card')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#fact-title')).toHaveText(targetLabel.name);
  await page.click('#btn-fact-close');
  await page.screenshot({ path: 'test-results/explorer-berlin.png' });

  // Repeated city switching: memory bundle cache <=2, registered landmark meshes replaced, zero GL errors.
  const sequence = [
    'prague-old-town',
    'leipzig-center',
    'berlin-mitte',
    'prague-old-town',
    'berlin-mitte',
    'leipzig-center',
  ];
  const gpuCounts: number[] = [];
  for (const cityId of sequence) {
    await page.selectOption('#explorer-city-select', cityId);
    await expect
      .poll(
        () =>
          page.evaluate<{
            screen: string;
            cityId: string | undefined;
            draws: number;
            loadingHidden: boolean;
          }>(() => ({
            screen: window.__atlasSession!.screen,
            cityId: window.__atlasSession!.view?.city.id,
            draws: window.__atlasSession!.view?.snapshotInfo.drawCalls ?? 0,
            loadingHidden: document.getElementById('screen-loading')!.hidden,
          })),
        { timeout: 90_000 },
      )
      .toMatchObject({ screen: 'explorer', cityId, loadingHidden: true });
    await expect
      .poll(() => page.evaluate<number>(() => window.__atlasSession!.view!.snapshotInfo.drawCalls), {
        timeout: 60_000,
      })
      .toBeGreaterThan(0);
    const info = await page.evaluate(() => ({
      gpu: window.__atlasSession!.view!.renderer.gpuMeshCount,
      landmarks: window.__atlasSession!.view!.renderer.registeredLandmarkCount,
      cachedBundles: window.__atlasSession!.bundleCache.resolvedCount,
      glError: window.__atlasSession!.view!.renderer.gl.getError(),
    }));
    expect(info.cachedBundles).toBeLessThanOrEqual(2);
    expect(info.landmarks).toBe(6); // exactly 6 explicit models per quiz city
    expect(info.glError).toBe(0);
    gpuCounts.push(info.gpu);
  }
  // GPU mesh count stays bounded and returns near baseline (no linear growth across switches).
  expect(Math.max(...gpuCounts) - Math.min(...gpuCounts)).toBeLessThan(1200);
  const finalCount = gpuCounts[gpuCounts.length - 1]!;
  await page.selectOption('#explorer-city-select', 'leipzig-center');
  await expect
    .poll(() => page.evaluate(() => window.__atlasSession!.view?.city.id), { timeout: 90_000 })
    .toBe('leipzig-center');
  await page.waitForTimeout(600);
  const repeatedCityGpu = await page.evaluate(() => window.__atlasSession!.view!.renderer.gpuMeshCount);
  expect(Math.abs(repeatedCityGpu - finalCount)).toBeLessThan(150);

  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('Europe and Germany tour packs and every new city bundle work in the production build', async ({
  page,
}) => {
  test.setTimeout(900_000);
  const { external, errors } = await trackOfflineAndErrors(page);
  await openHome(page);
  await expect(page.locator('#home-title')).toHaveText('Atlas Quest');
  const packIds = await page
    .locator('#tour-pack-select option')
    .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  expect(packIds).toEqual(['europe', 'germany']);
  const pools = await page.evaluate(() => ({
    europe: window.__atlasSession!.poolForTourPack('europe').map((lm) => lm.id),
    germany: window.__atlasSession!.poolForTourPack('germany').map((lm) => lm.id),
  }));
  expect(pools.europe).toHaveLength(94);
  expect(pools.germany).toHaveLength(22);
  expect(pools.europe.some((id) => id.endsWith('leipzig'))).toBe(false);
  expect(pools.germany.some((id) => id === 'st-thomas-church-leipzig')).toBe(true);

  await page.selectOption('#tour-pack-select', 'germany');
  await expect(page.locator('#tour-pack-select')).toHaveValue('germany');
  await expect(page.locator('#home-stats')).toContainText('/ 22 postcards');

  const expectedByCity: Record<string, number> = {
    'rome-historic-centre': 6,
    'athens-historic-centre': 6,
    'lisbon-tagus-centre': 6,
    'budapest-danube-centre': 6,
    'warsaw-old-town': 6,
    'stockholm-gamla-stan': 6,
    'munich-centre': 2,
    'cologne-centre': 1,
    'hamburg-hafencity': 1,
    'schwangau-castles': 1,
    'dresden-altstadt': 2,
    'heidelberg-old-town': 1,
    'potsdam-sanssouci': 1,
    'aachen-centre': 1,
  };
  for (const [cityId, expectedCount] of Object.entries(expectedByCity)) {
    await page.evaluate((id) => window.__atlasSession!.startExplorer(id), cityId);
    await expect
      .poll(() => page.evaluate(() => window.__atlasSession!.view?.city.id), { timeout: 120_000 })
      .toBe(cityId);
    await expect
      .poll(() => page.evaluate(() => window.__atlasSession!.view?.renderer.registeredLandmarkCount ?? 0), {
        timeout: 120_000,
      })
      .toBe(expectedCount);
  }

  await page.evaluate(() => window.__atlasSession!.startNewTour({ seed: 4242 }));
  await expect.poll(() => page.evaluate(() => window.__atlasSession!.activeTour?.packId)).toBe('germany');
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('touch mobile layouts, resize, Explorer and touch-only quiz work without clipped controls', async ({
  browser: browserInstance,
}) => {
  test.setTimeout(240_000);
  const context = await browserInstance.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    const { external, errors } = await trackOfflineAndErrors(page);

    const expectInsideViewport = async (selector: string) => {
      const box = await page.locator(selector).boundingBox();
      expect(box, `${selector} should have a bounding box`).not.toBeNull();
      const viewport = page.viewportSize()!;
      expect(box!.x, `${selector} left edge`).toBeGreaterThanOrEqual(0);
      expect(box!.y, `${selector} top edge`).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, `${selector} right edge`).toBeLessThanOrEqual(viewport.width + 1);
      expect(box!.y + box!.height, `${selector} bottom edge`).toBeLessThanOrEqual(viewport.height + 1);
    };

    await openHome(page);
    await expect(page.locator('#btn-alt-up, #btn-alt-down')).toHaveCount(0);
    await page.tap('#btn-explorer');
    await expect(page.locator('#screen-explorer')).toBeVisible({ timeout: 90_000 });

    for (const selector of [
      '#btn-explorer-home',
      '#explorer-city-select',
      '#btn-toggle-local-names',
      '#btn-reset-view',
    ]) {
      await expectInsideViewport(selector);
    }

    // Touch minimap navigation remains available on phones.
    const beforeMapTap = await page.evaluate(() => window.__atlasSession!.view!.snapshotInfo.cameraTarget);
    const mapPoint = await page.evaluate(() => {
      const size = Math.round(
        Math.max(110, Math.min(180, Math.min(window.innerWidth, window.innerHeight) * 0.2)),
      );
      return {
        x: window.innerWidth - size - 16 + size * 0.25,
        y: window.innerHeight - size - 16 + size * 0.3,
      };
    });
    await page.touchscreen.tap(mapPoint.x, mapPoint.y);
    await expect
      .poll(() =>
        page.evaluate((before) => {
          const current = window.__atlasSession!.view!.snapshotInfo.cameraTarget;
          return Math.hypot(current[0] - before[0], current[2] - before[2]);
        }, beforeMapTap),
      )
      .toBeGreaterThan(10);

    const item = page.locator('#explorer-landmark-list .explorer-landmark-item').first();
    await item.tap();
    await expect(page.locator('#fact-card')).toBeVisible();
    await expectInsideViewport('#fact-card');
    for (const selector of ['#btn-fact-continue', '#btn-fact-close']) {
      await page.locator(selector).evaluate((node) => node.scrollIntoView({ block: 'nearest' }));
      await expectInsideViewport(selector);
      const box = await page.locator(selector).boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await page.tap('#btn-fact-close');
    await expect(page.locator('#fact-card')).toBeHidden();
    await page.tap('#btn-toggle-local-names');
    expect(await page.evaluate(() => window.__atlasSession!.snapshot().settings.localNamesEnabled)).toBe(
      true,
    );

    // Phone landscape and narrow-phone resizes keep essential controls inside the viewport.
    for (const viewport of [
      { width: 844, height: 390 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(300);
      await expect(page.locator('#screen-explorer')).toBeVisible();
      for (const selector of [
        '#btn-explorer-home',
        '#explorer-city-select',
        '#btn-toggle-local-names',
        '#btn-reset-view',
      ]) {
        await expectInsideViewport(selector);
      }
    }

    // Return to portrait and complete a real touch-only quiz answer and fact-card transition.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.tap('#btn-explorer-home');
    await expect(page.locator('#screen-home')).toBeVisible();
    await page.tap('#btn-new-tour');
    await expect(page.locator('#screen-quiz')).toBeVisible({ timeout: 90_000 });
    for (const selector of ['#quiz-round', '#quiz-score', '#btn-quiz-photo-toggle', '#btn-pause-quiz']) {
      await expectInsideViewport(selector);
    }
    await page.tap('#btn-quiz-photo-toggle');
    await page.tap('#btn-hint');
    await expect(page.locator('#hint-feedback')).toBeVisible();
    const answer = await page.evaluate(() => window.__atlasSession!.activeTour!.round!.correctChoiceId);
    await page.locator(`.choice-button[data-choice-id="${answer}"]`).tap();
    await expect(page.locator('#fact-card')).toBeVisible();
    await page.locator('#btn-fact-continue').tap();
    await expect(page.locator('#quiz-round')).toContainText('Round 2 / 10', { timeout: 90_000 });

    expect(external).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

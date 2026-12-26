import AxeBuilder from '@axe-core/playwright';
import { expect, openWithSite, SITE, test } from './fixtures';

test('a new visitor finds a place and gets an answer', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Where will you observe from?').fill('Testb');
  await page.getByRole('button', { name: /Testbridge/ }).click();
  await page.getByLabel('How dark is the sky there?').selectOption('4');
  await page.getByRole('button', { name: 'Show my nights' }).click();
  await expect(page.getByText('Tonight', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Not a night for stargazing');
  await page.reload();
  await expect(page.getByRole('button', { name: /Change place: Testbridge/ })).toBeVisible();
});

test('picks out the one clear night and explains it', async ({ page }) => {
  await openWithSite(page);
  await expect(page.getByRole('heading', { name: /Best night ahead/ })).toContainText('Tuesday 29 December');
  await page.getByRole('button', { name: /^Tue 29 .*(Excellent|Good)/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/20:00 to \d\d:\d\d/);
  await expect(page.locator('.reasons li').first()).toBeVisible();
  await page.getByRole('button', { name: /^Show cloud layers/ }).click();
  await expect(page.getByRole('table')).toContainText('Low cloud %');
});

test('a target can be found on the map, by direction and height', async ({ page }) => {
  await openWithSite(page);
  await page.getByRole('button', { name: /^Tue 29 / }).click();
  const first = page.locator('.targets button').first();
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.map-side [aria-live]')).toContainText(/fists? above the horizon|high up|overhead/);
});

test('keeps working, and says so, when haze and ensemble data fail', async ({ page }) => {
  await page.route(/air-quality-api|ensemble-api/, (route) => route.abort());
  await openWithSite(page);
  await expect(page.getByText(/Not available right now/)).toContainText('haze');
  await expect(page.getByRole('heading', { name: /Best night ahead/ })).toBeVisible();
});

test('still shows the sky and events with no forecast at all', async ({ page }) => {
  await page.route(/open-meteo\.com/, (route) => route.abort());
  await openWithSite(page);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Coming up' })).toBeVisible();
  await expect(page.locator('.targets button').first()).toBeVisible();
});

test('red light leaves no blue or green anywhere on the page, and is remembered', async ({ page }) => {
  await openWithSite(page);
  await page.getByRole('button', { name: 'Red light' }).click();
  await page.reload();
  await expect(page.getByRole('table')).toBeVisible();
  const shot = await page.screenshot({ fullPage: true });
  // Judged on every pixel, so that the map, charts, native controls and text smoothing all count.
  const worst = await page.evaluate(async (data) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]));
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image, 0, 0);
    const { data: px } = context.getImageData(0, 0, image.width, image.height);
    let excess = 0;
    for (let i = 0; i < px.length; i += 4) excess = Math.max(excess, Math.max(px[i + 1] ?? 0, px[i + 2] ?? 0) - (px[i] ?? 0) / 2);
    return excess;
  }, shot.toString('base64'));
  expect(worst).not.toBeNull();
  expect(worst).toBeLessThanOrEqual(8);
});

for (const [name, width, textSize] of [['its usual size', 0, ''], ['320 pixels wide', 320, ''], ['double-size text', 0, '200%']] as const) {
  test(`never scrolls sideways at ${name}`, async ({ page }) => {
    if (width) await page.setViewportSize({ width, height: 700 });
    await openWithSite(page, { ...SITE, name: 'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch' });
    await expect(page.getByRole('table')).toBeVisible();
    await page.evaluate((size) => { document.documentElement.style.fontSize = size; }, textSize);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('works out space station passes and the aurora chance', async ({ page }) => {
  await openWithSite(page);
  const passes = page.getByRole('region', { name: 'Space station' });
  await expect(passes.getByText(/^\d\d:\d\d for \d min\. (Appears|Stays) in the |No visible passes/).first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Aurora' })).toContainText('Aurora is unlikely here.');
});

test('Enter picks the first match instead of saving the old place', async ({ page }) => {
  await openWithSite(page, { ...SITE, name: 'Old place' });
  await page.getByRole('button', { name: /Change place/ }).click();
  const search = page.getByLabel('Where will you observe from?');
  await search.fill('Testb');
  await search.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button', { name: /Testbridge/ })).toBeVisible();
  await search.press('Enter');
  await expect(page.locator('.chosen')).toContainText('Testbridge');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: /Change place: Testbridge/ })).toBeFocused();
});

test('tapping or clicking the chart shows that hour', async ({ page }) => {
  await openWithSite(page);
  const chart = page.locator('.strip');
  await chart.scrollIntoViewIfNeeded();
  await chart.click({ position: { x: 150, y: 60 } });
  await expect(page.locator('.tip')).toContainText('/100');
});

test('after the last dark hour, tonight means the coming evening', async ({ page }) => {
  await page.clock.setFixedTime(Date.parse('2026-12-30T07:30:00Z'));
  await openWithSite(page);
  await expect(page.getByRole('button', { name: /^Tonight 30 / })).toBeVisible();
});

for (const mode of ['normal', 'red'] as const) {
  test(`has no detectable accessibility faults in ${mode} light`, async ({ page }) => {
    await openWithSite(page);
    await expect(page.getByRole('table')).toBeVisible();
    if (mode === 'red') await page.getByRole('button', { name: 'Red light' }).click();
    // Let the short colour transitions settle before contrast is measured.
    await page.waitForTimeout(250);
    const faults = async () => (await new AxeBuilder({ page }).analyze()).violations
      .map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    expect(await faults()).toEqual([]);
    await page.getByRole('button', { name: /Change place/ }).click();
    expect(await faults()).toEqual([]);
  });
}

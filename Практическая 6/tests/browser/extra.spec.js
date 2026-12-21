// Дополнительные браузерные проверки (доп. задание ARCH-06).
// Ограничения: контраст считается по вычисленным цветам элемента и первого непрозрачного фона,
// без учёта полупрозрачных слоёв, теней и сглаживания шрифта — это эвристика, а не замена аудиту.
import { test, expect } from '@playwright/test';

const contrastOf = (selector) => (sel) => {
  const el = document.querySelector(sel);
  const parse = (c) => c.match(/[\d.]+/g).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  let bg = [255, 255, 255];
  for (let e = el; e; e = e.parentElement) {
    const c = parse(getComputedStyle(e).backgroundColor);
    if (c.length < 4 || c[3] > 0) { bg = c; break; }
  }
  const [a, b] = [lum(parse(getComputedStyle(el).color)), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
};

for (const theme of ['light', 'dark']) {
  test(`alerts and tags keep WCAG AA contrast in ${theme} theme`, async ({ page }) => {
    await page.goto('/');
    if (theme === 'dark') await page.locator('#theme-toggle').click();
    for (const sel of [
      '.alerts-stack .ui-alert--info .ui-alert__text',
      '.alerts-stack .ui-alert--success .ui-alert__text',
      '.alerts-stack .ui-alert--warning .ui-alert__text',
      '.alerts-stack .ui-alert--danger .ui-alert__text',
      '#tags .ui-tag--neutral',
      '#tags .ui-tag--success',
      '#tags .ui-tag--warning',
      '#tags .ui-tag--danger',
    ]) {
      const ratio = await page.evaluate(contrastOf(sel), sel);
      expect(ratio, `${sel} в теме ${theme}`).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test('danger tag, danger alert and danger button stay independent families', async ({ page }) => {
  await page.goto('/');
  const bg = (sel) => page.locator(sel).first().evaluate((el) => getComputedStyle(el).backgroundColor);
  const button = await bg('#buttons .ui-button--danger');
  const tag = await bg('#tags .ui-tag--danger');
  const alert = await bg('.alerts-stack .ui-alert--danger');
  expect(tag).not.toBe(button);
  expect(alert).not.toBe(button);
  expect(await page.locator('[class*="is-danger"]').count()).toBe(0);
});

test('vendor widget keeps its look and does not leak into the library', async ({ page }) => {
  await page.goto('/');
  const action = page.locator('.legacy-action');
  await expect(action).toBeVisible();
  expect(await action.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('0px');
  expect(await page.locator('.legacy-widget').evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Georgia');
  const libraryRadius = await page.locator('#buttons .ui-button--primary').first().evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
  expect(libraryRadius).toBe('12px');
});

test('reduced motion removes hover movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const button = page.locator('#buttons .ui-button--primary').first();
  await button.hover();
  expect(await button.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
});

// Конверт A (стресс-тест): статус «Приостановлено» для двух семейств без глобального .is-paused.
test('paused tag and paused alert share one semantic color but stay independent', async ({ page }) => {
  await page.goto('/');
  const style = (sel, prop) => page.locator(sel).evaluate((el, p) => getComputedStyle(el)[p], prop);
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await page.locator('#theme-toggle').click();
    const tagInk = await style('#tags .ui-tag--paused', 'color');
    const alertInk = await style('.ui-alert--paused', 'color');
    expect(tagInk, `единый цвет роли paused в теме ${theme}`).toBe(alertInk);
    for (const sel of ['#tags .ui-tag--paused', '.ui-alert--paused .ui-alert__text']) {
      expect(await page.evaluate(contrastOf(sel), sel)).toBeGreaterThanOrEqual(4.5);
    }
    // Соседи не изменились: danger-метка и уведомления стека сохраняют свои роли.
    expect(await style('#tags .ui-tag--danger', 'color')).not.toBe(tagInk);
    expect(await page.locator('.alerts-stack > .ui-alert').count()).toBe(4);
  }
  expect(await page.locator('[class*="is-paused"]').count()).toBe(0);
});

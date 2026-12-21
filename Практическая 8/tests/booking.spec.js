import { test, expect } from '@playwright/test';

const KEY = 'spacebook:draft:v1';

async function fixtureDates(request) {
  const res = await request.get('/api/meta');
  return (await res.json()).fixtureDates;
}

/** Записать черновик в localStorage так же, как это делает приложение. */
async function seedDraft(page, data) {
  await page.goto('/');
  await page.evaluate(
    ([key, payload]) => localStorage.setItem(key, JSON.stringify({ version: 1, savedAt: new Date().toISOString(), data: payload })),
    [KEY, data],
  );
}

const readDraft = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), KEY);

test.describe('Маршрутизация и guard', () => {
  test('прямой переход на шаг 4 без данных возвращает на первый неполный шаг', async ({ page }) => {
    await page.goto('/booking/2/4');
    await expect(page).toHaveURL(/\/booking\/2\/2$/);
    await expect(page.getByRole('heading', { name: 'Дата и время' })).toBeVisible();
    await expect(page.locator('#form-error')).toHaveText('Сначала заполните шаг 2 «Дата и время».');
    // redirect через replaceState: «Назад» не возвращает на недоступный шаг 4
    expect(await page.evaluate(() => history.length)).toBe(2);
  });

  test('неизвестный адрес и несуществующее помещение показывают 404', async ({ page }) => {
    await page.goto('/no-such-page');
    await expect(page.getByRole('heading', { name: '404 — Страница не найдена' })).toBeVisible();
    await expect(page).toHaveTitle('404 — страница не найдена | SpaceBook');
    await page.goto('/spaces/999');
    await expect(page.getByText('Помещение № 999 не найдено.')).toBeVisible();
    await page.goto('/booking/2/9');
    await expect(page.getByRole('heading', { name: '404 — Страница не найдена' })).toBeVisible();
  });

  test('переходы по ссылкам не перезагружают документ, «Назад» работает', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => (window.__marker = 'same-document'));
    await page.getByRole('link', { name: 'Открыть каталог' }).click();
    await expect(page).toHaveURL(/\/spaces$/);
    await page.getByRole('link', { name: 'Подробнее: Переговорная «Север»' }).click();
    await expect(page.getByRole('heading', { name: 'Переговорная «Север»' })).toBeFocused();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Каталог помещений' })).toBeVisible();
    expect(await page.evaluate(() => window.__marker)).toBe('same-document');
  });
});

test.describe('Черновик и расчёт', () => {
  test('черновик переживает F5, итог пересчитывается: выходной, 4 ч, проектор = 5 684 ₽', async ({ page, request }) => {
    const { weekend } = await fixtureDates(request);
    await page.goto('/booking/2/1');
    await page.evaluate((key) => localStorage.removeItem(key), KEY);
    await page.reload();
    await page.getByRole('button', { name: 'Продолжить' }).click();
    await page.getByLabel('Дата').fill(weekend);
    await page.getByLabel('Начало (час)').fill('10');
    await page.getByLabel('Продолжительность (ч)').fill('4');
    await page.getByLabel('Количество участников').fill('5');
    await expect(page.locator('#total')).toHaveText('Итого: 5 184 ₽');
    await page.getByRole('button', { name: 'Продолжить' }).click();
    await page.getByLabel(/Проектор/).check();
    await expect(page.locator('#total')).toHaveText('Итого: 5 684 ₽');

    await page.reload();
    await expect(page).toHaveURL(/\/booking\/2\/3$/);
    await expect(page.getByLabel(/Проектор/)).toBeChecked();
    await expect(page.locator('#total')).toHaveText('Итого: 5 684 ₽');
    const saved = await readDraft(page);
    expect(saved.version).toBe(1);
    expect(saved.data).toEqual({ spaceId: 2, date: weekend, startHour: 10, hours: 4, people: 5, serviceIds: ['projector'] });
  });

  test('негативная валидация: вместимость и выход за 20:00 не пускают дальше', async ({ page, request }) => {
    const { weekday } = await fixtureDates(request);
    await seedDraft(page, { spaceId: 2, date: weekday, startHour: 18, hours: 3, people: 7, serviceIds: [] });
    await page.goto('/booking/2/2');
    await page.getByRole('button', { name: 'Продолжить' }).click();
    await expect(page).toHaveURL(/\/booking\/2\/2$/);
    await expect(page.locator('#error-people')).toHaveText('Вместимость помещения — 6 чел.');
    await expect(page.locator('#error-hours')).toContainText('не позже 20:00');
    await expect(page.getByLabel('Продолжительность (ч)')).toBeFocused();
    await expect(page.getByLabel('Количество участников')).toHaveAttribute('aria-invalid', 'true');
  });

  test('повреждённый черновик не ломает приложение', async ({ page }) => {
    await page.goto('/');
    await page.evaluate((key) => localStorage.setItem(key, '{broken json'), KEY);
    await page.goto('/booking/2/1');
    await expect(page.getByText('Сохранённый черновик повреждён или устарел')).toBeVisible();
    await expect(page.getByLabel('Выбранное помещение')).toHaveValue('2');
  });
});

test.describe('Отправка на сервер', () => {
  test('409: черновик сохраняется, после выбора свободного времени — 201 и чистый черновик', async ({ page, request }) => {
    const { weekday } = await fixtureDates(request);
    await seedDraft(page, { spaceId: 2, date: weekday, startHour: 12, hours: 2, people: 4, serviceIds: ['projector'] });
    await page.goto('/booking/2/4');
    const conflict = page.waitForResponse((r) => r.url().endsWith('/api/bookings') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Подтвердить' }).click();
    expect((await conflict).status()).toBe(409);

    await expect(page).toHaveURL(/\/booking\/2\/2$/);
    await expect(page.getByRole('alert').filter({ hasText: 'Время уже занято' })).toBeVisible();
    await expect(page.locator('#busy')).toContainText('Занято в этот день: 12:00–14:00.');
    expect((await readDraft(page)).data.serviceIds).toEqual(['projector']);

    await page.getByRole('button', { name: 'Выбрать начало 14:00' }).click();
    await page.getByRole('button', { name: 'Продолжить' }).click();
    await page.getByRole('button', { name: 'Продолжить' }).click();
    const created = page.waitForResponse((r) => r.url().endsWith('/api/bookings') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Подтвердить' }).click();
    const response = await created;
    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.total).toBe(2900);

    await expect(page).toHaveURL(new RegExp(`/confirmation/${body.id}$`));
    await expect(page.getByText(`Бронь № ${body.id} • 2 900 ₽`)).toBeVisible();
    expect(await readDraft(page)).toBeNull();
    await page.getByRole('link', { name: 'Мои бронирования' }).first().click();
    await expect(page.getByRole('heading', { name: `Переговорная «Север» • № ${body.id}` })).toBeVisible();
  });

  test('двойной клик по «Подтвердить» отправляет ровно один POST', async ({ page, request }) => {
    const { weekday } = await fixtureDates(request);
    await seedDraft(page, { spaceId: 6, date: weekday, startHour: 9, hours: 2, people: 2, serviceIds: [] });
    let posts = 0;
    await page.route('**/api/bookings', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      posts += 1;
      await new Promise((r) => setTimeout(r, 600)); // медленная сеть
      return route.continue();
    });
    await page.goto('/booking/6/4');
    const confirm = page.getByRole('button', { name: 'Подтвердить' });
    await confirm.dblclick();
    await expect(page.locator('#next-step')).toBeDisabled();
    await expect(page.locator('#next-step')).toHaveText('Отправляем…');
    await expect(page).toHaveURL(/\/confirmation\/\d+$/);
    expect(posts).toBe(1);
  });

  test('обрыв сети при подтверждении: понятное сообщение, черновик не теряется', async ({ page, request }) => {
    const { weekday } = await fixtureDates(request);
    const data = { spaceId: 10, date: weekday, startHour: 11, hours: 1, people: 3, serviceIds: ['coffee'] };
    await seedDraft(page, data);
    await page.route('**/api/bookings', (route) => (route.request().method() === 'POST' ? route.abort('internetdisconnected') : route.continue()));
    await page.goto('/booking/10/4');
    await page.getByRole('button', { name: 'Подтвердить' }).click();
    await expect(page.locator('#form-error')).toContainText('Нет соединения с сервером. Черновик сохранён');
    await expect(page).toHaveURL(/\/booking\/10\/4$/);
    await expect(page.getByRole('button', { name: 'Подтвердить' })).toBeEnabled();
    expect((await readDraft(page)).data).toEqual(data);
  });

  test('422 от сервера: сообщение и возврат на шаг с неверными данными', async ({ page, request }) => {
    const { weekday } = await fixtureDates(request);
    await seedDraft(page, { spaceId: 14, date: weekday, startHour: 16, hours: 2, people: 6, serviceIds: [] });
    // Имитация расхождения правил клиента и сервера: сервер отклоняет данные
    await page.route('**/api/bookings', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ message: 'Превышена вместимость' }) })
        : route.continue(),
    );
    await page.goto('/booking/14/4');
    await page.getByRole('button', { name: 'Подтвердить' }).click();
    await expect(page).toHaveURL(/\/booking\/14\/2$/);
    await expect(page.locator('#form-error')).toHaveText('Сервер отклонил данные: Превышена вместимость. Исправьте и повторите.');
    expect((await readDraft(page)).data.people).toBe(6);
  });
});

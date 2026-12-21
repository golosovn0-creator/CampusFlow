// Модульные проверки чистых функций: node --test tests/unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculatePrice, isCalendarDate, isWeekend, overlaps, freeStarts } from '../../src/domain/pricing.js';
import { validateStep, firstInvalidStep } from '../../src/domain/validation.js';

const tariffs = { openHour: 9, closeHour: 20, minHours: 1, maxHours: 8, weekendFactor: 1.2, discountFromHours: 4, discountRate: 0.1 };
const room2 = { id: 2, hourlyRate: 1200, capacity: 6, services: ['projector', 'coffee', 'board'] };
const services = [
  { id: 'projector', price: 500 },
  { id: 'coffee', price: 800 },
  { id: 'board', price: 700 },
];
const WEEKDAY = '2026-12-22'; // вторник
const WEEKEND = '2026-12-26'; // суббота
const draft = (patch) => ({ spaceId: 2, date: WEEKDAY, startHour: 10, hours: 3, people: 4, serviceIds: [], ...patch });

test('контрольные суммы из задания', () => {
  assert.equal(calculatePrice(room2, draft(), services, tariffs).total, 3600);
  assert.equal(calculatePrice(room2, draft({ hours: 4 }), services, tariffs).total, 4320);
  assert.equal(calculatePrice(room2, draft({ date: WEEKEND }), services, tariffs).total, 4320);
  assert.equal(calculatePrice(room2, draft({ date: WEEKEND, hours: 4, serviceIds: ['projector'] }), services, tariffs).total, 5684);
  assert.equal(calculatePrice(room2, draft({ hours: 2, serviceIds: ['projector'] }), services, tariffs).total, 2900);
});

test('скидка с 4 часов, услуги разово и без скидки', () => {
  const p = calculatePrice(room2, draft({ hours: 4, serviceIds: ['coffee', 'board'] }), services, tariffs);
  assert.deepEqual([p.rent, p.discount, p.extras, p.total], [4800, 480, 1500, 5820]);
  assert.equal(calculatePrice(room2, draft({ hours: 3 }), services, tariffs).discount, 0);
});

test('округление только в конце', () => {
  const desk = { id: 1, hourlyRate: 333, capacity: 1, services: [] };
  // 333 × 5 × 1.2 = 1998; −10% = 1798.2 → 1798
  assert.equal(calculatePrice(desk, draft({ spaceId: 1, date: WEEKEND, hours: 5, people: 1 }), services, tariffs).total, 1798);
});

test('без даты расчёт предварительный, без часов — нет цены', () => {
  assert.equal(calculatePrice(room2, draft({ date: '' }), services, tariffs).preliminary, true);
  assert.equal(calculatePrice(room2, draft({ hours: null }), services, tariffs), null);
  assert.equal(calculatePrice(room2, draft({ hours: 9 }), services, tariffs), null);
});

test('календарные даты и выходные', () => {
  assert.equal(isCalendarDate('2026-02-30'), false);
  assert.equal(isCalendarDate('2028-02-29'), true);
  assert.equal(isWeekend(WEEKEND), true);
  assert.equal(isWeekend(WEEKDAY), false);
});

test('полуоткрытые интервалы и свободные начала', () => {
  const busy = [{ spaceId: 2, date: WEEKDAY, startHour: 12, hours: 2 }];
  assert.equal(overlaps(busy[0], { spaceId: 2, date: WEEKDAY, startHour: 14, hours: 2 }), false);
  assert.equal(overlaps(busy[0], { spaceId: 2, date: WEEKDAY, startHour: 13, hours: 2 }), true);
  assert.deepEqual(freeStarts(busy, { spaceId: 2, date: WEEKDAY, hours: 2 }, tariffs), [9, 10, 14, 15, 16, 17, 18]);
});

test('валидация шага 2 и guard', () => {
  const meta = { today: '2026-12-21' };
  const bad = validateStep(2, draft({ people: 7, startHour: 18, hours: 3 }), room2, meta, tariffs);
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.people && bad.errors.hours);
  assert.equal(validateStep(2, draft({ date: '2026-12-20' }), room2, meta, tariffs).errors.date, 'Дата уже прошла — выберите сегодня или позже.');
  assert.equal(firstInvalidStep(4, draft({ date: '' }), room2, meta, tariffs), 2);
  assert.equal(firstInvalidStep(4, draft({ serviceIds: ['projector', 'projector'] }), room2, meta, tariffs), 3);
  assert.equal(firstInvalidStep(4, draft(), room2, meta, tariffs), null);
});

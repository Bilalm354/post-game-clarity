import { expect, test } from '@playwright/test';

test('loads sample data and opens a match on a phone', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Load Sample Football Data' }).tap();
  await expect(page.getByText('Loaded 8 sample football matches.')).toBeVisible();

  const recent = page.getByRole('region', { name: 'Recent Matches' });
  const title = 'Thursday 8-a-side Derby';
  await recent.getByRole('link', { name: title }).tap();

  await expect(page).toHaveURL(/\/matches\/.+/);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(page.getByRole('main').getByText('70 min', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Heart Rate Effort' })).toBeVisible();

  // Nothing should push the page wider than the phone screen.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('the LinkedIn address opens the dashboard and keeps its path', async ({ page }) => {
  await page.goto('/linkedin');
  await expect(page.getByRole('button', { name: 'Load Sample Football Data' })).toBeVisible();
  await expect(page).toHaveURL(/\/linkedin$/);
});

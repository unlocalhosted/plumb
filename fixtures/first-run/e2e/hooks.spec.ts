// The page's test hooks: classes with no CSS, read only here.
import { expect, test } from '@playwright/test';

test('the drop zone and its rows', async ({ page }) => {
  await page.goto('/rules');
  await expect(page.getByText('Drop here')).toHaveClass(/x/);
  await expect(page.getByText('Drop here')).toHaveClass('is-drop row-hook');
  await expect(page.locator('.row-hook')).toHaveCount(1);
  await expect(page.locator('.row-zone.is-over')).toHaveCount(1);
});

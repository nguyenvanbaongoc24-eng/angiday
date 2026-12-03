import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1280', width: 1280, height: 860 },
] as const;

const THEMES = ['dark', 'light'] as const;

test.describe('A1.1 Design system (/design)', () => {
  for (const vp of VIEWPORTS) {
    for (const theme of THEMES) {
      test(`${vp.name} (${theme}) has no horizontal overflow and no serious/critical axe violations`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto('/design', { waitUntil: 'networkidle' });

        if (theme === 'light') {
          await page
            .getByRole('button', { name: 'Chế độ sáng' })
            .click();
          await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'light',
          );
        } else {
          await expect(page.locator('html')).toHaveAttribute(
            'data-theme',
            'dark',
          );
        }

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);

        const axeResults = await new AxeBuilder({ page }).analyze();
        const blocking = axeResults.violations.filter(
          (v) => v.impact === 'serious' || v.impact === 'critical',
        );
        expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
      });
    }
  }

  test('interactive controls, keyboard focus ring, and prefers-reduced-motion work', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/design', { waitUntil: 'networkidle' });

    // SegmentedControl
    const sangBtn = page.getByRole('button', { name: 'Sáng', exact: true });
    await sangBtn.click();
    await expect(sangBtn).toHaveAttribute('aria-pressed', 'true');

    // Chip toggle
    const haiSanChip = page.getByRole('button', { name: 'Hải sản & cá' });
    await haiSanChip.click();
    await expect(haiSanChip).toHaveAttribute('aria-pressed', 'true');

    // Tabs
    const themeTab = page.getByRole('tab', { name: 'Giao diện' });
    await themeTab.click();
    await expect(themeTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText(/Chọn 1 trong 5 theme/)).toBeVisible();

    // Toast trigger
    await page.getByRole('button', { name: 'Tôi chọn món này' }).click();
    await expect(
      page.getByText(/Đã chọn món "Bún riêu cua"/),
    ).toBeVisible();

    // Keyboard focus ring visible
    await page.keyboard.press('Tab');
    const outlineStyle = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return '';
      return getComputedStyle(el).outlineStyle;
    });
    expect(outlineStyle).not.toBe('none');
  });
});

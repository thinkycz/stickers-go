import { test, expect } from '@playwright/test';
import { open, button } from './helpers';
import { blank, item } from '../../resources/js/sticker/model';
test('saved print settings keep column names without spreadsheet values', async ({ page }) => {
    const d = blank('Orders');
    d.elements = [item('text', d.sheet, '{sku}')];
    await open(page, d);
    await button(page, 'Batch data').click();
    await page.getByLabel('Paste data').fill('sku,qty\nPRIVATE123,2');
    await page.getByText('Use rows').click();
    await button(page, 'Print preview').click();
    await page.getByLabel('Quantity column').selectOption('qty');
    await page.getByText('Print configurations', { exact: true }).click();
    page.once('dialog', (dlg) => dlg.accept('Roll'));
    await button(page, 'Save configuration').click();
    await expect(page.getByLabel('Configuration', { exact: true })).toHaveValue('Roll');
    const stored = await page.evaluate(
        async () =>
            new Promise<string>((resolve) => {
                const req = indexedDB.open('sticker-gen');
                req.onsuccess = () => {
                    const r = req.result.transaction('jobs').objectStore('jobs').getAll();
                    r.onsuccess = () => {
                        req.result.close();
                        resolve(JSON.stringify(r.result));
                    };
                };
            }),
    );
    expect(stored).toContain('sku');
    expect(stored).not.toContain('PRIVATE123');
    await page.reload();
    await button(page, 'Print preview').click();
    await page.getByText('Print configurations', { exact: true }).click();
    await page.getByLabel('Configuration', { exact: true }).selectOption('Roll');
    await button(page, 'Apply').click();
    await expect(page.getByText('Load matching spreadsheet columns')).toBeVisible();
});
test('preflight reveals every row and declining a warning cancels output', async ({ page }) => {
    const d = blank('Warnings');
    d.elements = [{ ...item('text', d.sheet, '{sku}'), w: 400 }];
    await open(page, d);
    await button(page, 'Batch data').click();
    await page.getByLabel('Paste data').fill('sku,qty\nABC,2\nZZZ,1');
    await page.getByText('Use rows').click();
    await button(page, 'Print preview').click();
    await page.locator('summary').filter({ hasText: 'Text overflow (2)' }).click();
    await page.getByText('Row 2 · Page 1 · #2').click();
    await expect(page.locator('[data-slot="1"]')).toHaveAttribute('data-problem', 'true');
    const pending = page.waitForEvent('dialog');
    const click = button(page, 'Download PDF').click();
    const dialog = await pending;
    expect(dialog.message()).toContain('Review warnings');
    await dialog.dismiss();
    await click;
    await expect(page.locator('progress')).toHaveCount(0);
});

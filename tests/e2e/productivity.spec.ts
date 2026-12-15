import { test, expect } from '@playwright/test';
import { open, button } from './helpers';
import { blank, item } from '../../resources/js/sticker/model';
test('palette inserts text and fitting survives reload', async ({ page }) => {
    await open(page, blank('Palette'));
    await page.keyboard.press('Control+k');
    await page.locator('dialog input').fill('Text');
    await page.locator('dialog').getByRole('button', { name: 'Text', exact: true }).click();
    await page.getByLabel('Shrink to fit').check();
    await expect(page.locator('header [role=status]')).toHaveText('Saved');
    await page.reload();
    await page.locator('.hit').first().click();
    await expect(page.getByLabel('Shrink to fit')).toBeChecked();
    await button(page, 'Zoom to selection').click();
});
test('component copies have independent layer ids', async ({ page }) => {
    const d = blank('Blocks');
    d.elements = [item('text', d.sheet), item('box', d.sheet)];
    await open(page, d);
    await page.keyboard.press('Control+a');
    page.on('dialog', (dlg) => dlg.accept('My block'));
    await button(page, 'More').click();
    await button(page, 'Save artwork').click();
    await page.locator('dialog h2').getByText('Saved').waitFor();
    await page.keyboard.press('Escape');
    await button(page, 'More').click();
    await page.locator('dialog').getByText('Assets', { exact: true }).click();
    await button(page, 'Insert').first().click();
    await expect(page.locator('.hit')).toHaveCount(4);
    await page.keyboard.press('Delete');
    await expect(page.locator('.hit')).toHaveCount(2);
});
test('text shrinks for long spreadsheet values only', async ({ page }) => {
    const d = blank('Sizes');
    const text = item('text', d.sheet, '{title}');
    if (text.type !== 'text') throw Error();
    d.version = 3;
    d.elements = [{ ...text, w: 22000, minSize: 4 }];
    await open(page, d);
    await button(page, 'Batch data').click();
    await page.getByLabel('Paste data').fill('title,qty\nTea,1\nLemon ginger tea,1');
    await page.getByText('Use rows').click();
    await button(page, 'Print preview').click();
    await expect(button(page, 'Download PDF')).toBeEnabled();
    const sizes = await page
        .locator('.paper .art text')
        .evaluateAll((nodes) => nodes.map((n) => (Number(n.getAttribute('font-size')) * 72) / 25400));
    expect(sizes[0]).toBeCloseTo(14);
    expect(sizes[1]).toBeLessThan(sizes[0]);
    expect(sizes[1]).toBeGreaterThanOrEqual(4);
});

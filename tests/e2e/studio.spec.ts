import { test, expect } from '@playwright/test';
import { button, open, pdf } from './helpers';
import { blank, item } from '../../resources/js/sticker/model';
import { samples } from '../../resources/js/sticker/templates';
import { readFile } from 'node:fs/promises';
import { createCanvas } from '@napi-rs/canvas';

test('inline editing, history, image export, reopen and local gallery', async ({ page }) => {
    await page.goto('/');
    await page.locator('.hero').click();
    const text = page.locator('.hit').nth(1);
    await text.dblclick();
    const edit = page.locator('.board textarea');
    await edit.fill('LIME');
    await edit.blur();
    await expect(page.locator('.board')).toContainText('LIME');
    await button(page, 'Undo').click();
    await expect(page.locator('.board')).toContainText('YUZU');
    await button(page, 'Redo').click();
    const image = createCanvas(8, 8);
    await page
        .locator('.editor input[type=file]')
        .setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: image.toBuffer('image/png') });
    await expect(page.locator('.board image')).toHaveCount(1);
    await expect(page.getByRole('status')).toHaveText('Saved');
    const url = page.url();
    const file = page.waitForEvent('download');
    await button(page, 'Export project').click();
    const content = await readFile(await (await file).path(), 'utf8');
    expect(content).toContain('data:image/png;base64,');
    await page.reload();
    await expect(page.locator('.board')).toContainText('LIME');
    await open(page, JSON.parse(content));
    expect(page.url()).not.toBe(url);
    await expect(page.locator('.board image')).toHaveCount(1);
    await page.locator('.brand').click();
    await expect(button(page, 'Favourite')).toHaveCount(2);
    await button(page, 'Favourite').first().click();
    await expect(page.locator('.actions .active')).toHaveCount(1);
    await button(page, 'Favourites').click();
    await expect(button(page, 'Favourite')).toHaveCount(1);
});
test('newer revision is preserved across tabs', async ({ page, context }) => {
    await open(page, samples()[0]);
    const other = await context.newPage();
    await other.goto(page.url());
    await expect(other.locator('.board')).toBeVisible();
    await page.getByLabel('Name', { exact: true }).fill('First');
    await expect(page.getByRole('status')).toHaveText('Saved');
    await other.getByLabel('Name', { exact: true }).fill('Second');
    await expect(other.getByRole('status')).toHaveText('Newer version');
    other.on('dialog', (dialog) => dialog.accept());
    await button(other, 'Save a copy').click();
    await expect(other.getByLabel('Name', { exact: true })).toHaveValue('Second copy');
    await page.reload();
    await expect(page.getByLabel('Name', { exact: true })).toHaveValue('First');
});
test('100 rows, five A4 pages and no persistent or transmitted records', async ({ page }) => {
    const d = blank('Serial');
    d.elements = [item('text', d.sheet, '{sku}')];
    const sent: string[] = [];
    page.on('request', (req) => sent.push(req.url() + (req.postData() ?? '')));
    await open(page, d);
    await button(page, 'Batch data').click();
    await page
        .getByLabel('Paste data')
        .fill(
            'sku,qty\n' + Array.from({ length: 100 }, (_, i) => 'TEST-' + String(i).padStart(3, '0') + ',1').join('\n'),
        );
    await page.getByText('Use rows').click();
    await button(page, 'Print preview').click();
    await expect(page.locator('.pager')).toContainText('1 / 5');
    await button(page, 'Skip position 1').click();
    await expect(page.locator('[data-slot="1"]')).toContainText('TEST-000');
    const data = await pdf(page);
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = getDocument({ data: new Uint8Array(data) });
    const doc = await task.promise;
    expect(doc.numPages).toBe(5);
    const last = await doc.getPage(5);
    expect((await last.getTextContent()).items.map((x) => ('str' in x ? x.str : '')).join('')).toContain('TEST-099');
    await task.destroy();
    const file = page.waitForEvent('download');
    await button(page, 'Export project').click();
    expect(await readFile(await (await file).path(), 'utf8')).not.toContain('TEST-');
    expect(sent.join('')).not.toContain('TEST-');
    const saved = await page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve) => {
            const r = indexedDB.open('sticker-gen');
            r.onsuccess = () => resolve(r.result);
        });
        return new Promise<string>((resolve) => {
            const r = db.transaction('projects').objectStore('projects').getAll();
            r.onsuccess = () => resolve(JSON.stringify(r.result));
        });
    });
    expect(saved).not.toContain('TEST-');
    await page.reload();
    await expect(page.getByRole('alert')).toContainText('Missing field');
});
test('touch controls, sheet validation and calibration', async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true });
    await page.goto('/');
    await button(page, 'New design').tap();
    await button(page, 'Blank label').tap();
    await button(page, 'Text').tap();
    await button(page, 'Properties').tap();
    await expect
        .poll(async () =>
            page.evaluate(
                () =>
                    document.querySelector('.board')!.getBoundingClientRect().bottom <=
                    document.querySelector('aside.opened')!.getBoundingClientRect().top,
            ),
        )
        .toBe(true);
    await page.getByLabel('Content').fill('Mobile');
    await page.locator('.mobileClose').tap();
    await expect(page.locator('.board')).toContainText('Mobile');
    await button(page, 'Sheet').tap();
    const width = page.getByLabel('Width', { exact: true });
    await width.fill('999');
    await width.blur();
    await expect(page.getByRole('alert')).toContainText('Invalid layout');
    await width.fill('60');
    await width.blur();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await button(page, 'Print preview').tap();
    await page.getByLabel('Calibration sheet').check();
    await expect(page.locator('.cell.cut')).toHaveCount(24);
    await page.close();
});
for (const theme of ['light', 'dark'] as const)
    for (const width of [390, 768, 1024, 1440])
        test('gallery and editor at ' + width + theme, async ({ page }) => {
            await page.emulateMedia({ colorScheme: theme });
            await page.addInitScript(() => {
                navigator.storage.estimate = async () => ({ quota: 1024 * 1024 * 1024, usage: 2097152 });
            });
            const suffix = width + (theme === 'dark' ? '-dark' : '');
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
            await page.goto('/');
            await page.locator('.hero').waitFor();
            await expect(page).toHaveScreenshot('gallery-' + suffix + '.png');
            await page.locator('.hero').click();
            await page.locator('.board').waitFor();
            await page.mouse.move(0, 0);
            await expect(page).toHaveScreenshot('editor-' + suffix + '.png');
        });
test('5,000 labels stay paginated and excessive copies block printing', async ({ page }) => {
    const d = blank('Maximum');
    d.elements = [item('text', d.sheet, '{sku}')];
    await open(page, d);
    await button(page, 'Batch data').click();
    const csv = 'sku,name\n' + Array.from({ length: 5000 }, (_, i) => 'A' + i + ',Coffee').join('\n');
    await page
        .locator('dialog input[type=file]')
        .setInputFiles({ name: 'batch.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await page.getByText('Use rows').click();
    await button(page, 'Print preview').click();
    await expect(page.locator('.pager')).toContainText('1 / 209');
    await page.getByLabel('Copies').fill('2');
    await page.getByLabel('Copies').blur();
    await expect(button(page, 'Print / PDF')).toBeDisabled();
    await page.getByLabel('Copies').fill('1');
    await page.getByLabel('Copies').blur();
    await page.evaluate(() => {
        window.print = () => {
            document.title = String(document.querySelectorAll('.output [data-slot]').length);
        };
    });
    await button(page, 'Print / PDF').click();
    await expect(page).toHaveTitle('5000', { timeout: 15000 });
});
test('unavailable storage still permits local editing and file recovery', async ({ page }) => {
    await page.addInitScript(() =>
        Object.defineProperty(window, 'indexedDB', {
            get() {
                throw Error('Storage unavailable');
            },
        }),
    );
    await page.goto('/');
    await page.locator('.hero').click();
    await expect(page.locator('.board')).toBeVisible();
    await expect(button(page, 'Try again')).toBeVisible();
    const file = page.waitForEvent('download');
    await button(page, 'Export project').click();
    expect(await readFile(await (await file).path(), 'utf8')).toContain('YUZU');
});
test('pointer transform, keyboard movement, snapping and undo', async ({ page }) => {
    const d = blank('Drag');
    d.elements = [item('text', d.sheet, 'Tea')];
    await open(page, d);
    const hit = page.locator('.hit');
    const original = await hit.locator('..').getAttribute('transform');
    const box = (await hit.boundingBox())!;
    const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 55, y + 20, { steps: 5 });
    await page.mouse.up();
    expect((await hit.boundingBox())!.x).toBeGreaterThan(box.x + 45);
    await page.keyboard.press('Control+z');
    await expect(hit.locator('..')).toHaveAttribute('transform', original!);
    await page.keyboard.press('Shift+ArrowRight');
    expect((await hit.boundingBox())!.x).toBeGreaterThan(box.x);
});
test('reject invalid files, save and reuse a sheet preset', async ({ page }) => {
    await page.goto('/');
    await button(page, 'New design').click();
    await page
        .locator('dialog input[type=file]')
        .setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{"version":7}') });
    await expect(page.getByRole('alert')).toHaveText('Invalid project file');
    await button(page, 'Blank label').click();
    await button(page, 'Sheet').click();
    await page.getByRole('combobox', { name: 'Paper', exact: true }).selectOption('Letter');
    page.on('dialog', (dialog) => dialog.accept('Office'));
    await button(page, 'Save preset').click();
    await expect(page.getByText('Preset saved')).toBeVisible();
    await expect(page.locator('header [role=status]')).toHaveText('Saved');
    await page.locator('.brand').click();
    await page.getByRole('link', { name: 'Presets' }).click();
    await page.locator('.tile').first().click();
    await button(page, 'Sheet').click();
    await expect(page.getByRole('combobox', { name: 'Paper', exact: true })).toHaveValue('Letter');
});

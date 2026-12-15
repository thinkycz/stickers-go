import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { button, open } from './helpers';
import { samples } from '../../resources/js/sticker/templates';
import { blank, item } from '../../resources/js/sticker/model';

test('version one upgrades on edit, checkpoint restore, trash and recover', async ({ page }) => {
    const d = samples()[0];
    d.version = 1;
    await open(page, d);
    const name = page.getByLabel('Name', { exact: true });
    page.on('dialog', (dialog) => dialog.accept('Original'));
    await button(page, 'More').click();
    await button(page, 'History').click();
    await button(page, 'Checkpoint').click();
    await expect(page.getByText('Original', { exact: true })).toBeVisible();
    await page.locator('dialog').getByRole('button', { name: 'Close', exact: true }).click();
    await name.fill('Edition 2');
    await expect(page.locator('header [role=status]')).toHaveText('Saved');
    await button(page, 'More').click();
    await button(page, 'History').click();
    await page
        .locator('.stockRow')
        .filter({ hasText: 'Original' })
        .getByRole('button', { name: 'Restore', exact: true })
        .click();
    await expect(name).toHaveValue(d.name);
    await expect(page.locator('header [role=status]')).toHaveText('Saved');
    await page.locator('.brand').click();
    await button(page, 'Delete').click();
    await expect(button(page, 'Delete')).toHaveCount(0);
    await page.locator('nav a[href="/trash"]').click();
    await button(page, 'Restore').click();
    await expect(button(page, 'Restore')).toHaveCount(0);
    await page.locator('.brand').click();
    await expect(page.locator('.actions')).toHaveCount(1);
});
test('library archive round trip with images and rejects malformed input', async ({ page, browser, baseURL }) => {
    await open(page, samples()[0]);
    await page.locator('.editor input[type=file]').setInputFiles('public/icon-192.png');
    await expect(page.locator('.board image')).toHaveCount(1);
    await expect(page.locator('header [role=status]')).toHaveText('Saved');
    await page.goto('/backup');
    const event = page.waitForEvent('download');
    await button(page, 'Download library').click();
    const buffer = await readFile(await (await event).path());
    const target = await browser.newPage({ baseURL });
    await target.goto('/backup');
    const file = target.locator('input[type=file]');
    await file.setInputFiles({ name: 'invalid.zip', mimeType: 'application/zip', buffer: Buffer.from('bad') });
    await expect(target.getByText('Archive failed')).toBeVisible();
    await file.setInputFiles({ name: 'library.sticker.zip', mimeType: 'application/zip', buffer });
    await button(target, 'Restore as copies').click();
    await expect(target.getByText('Restored', { exact: true })).toBeVisible();
    await target.locator('.brand').click();
    await target.locator('.cards section .tile').first().click();
    await expect(target.locator('.board image')).toHaveAttribute('href', /^data:image\/png/);
    await target.close();
});
test('offline reopen, edit and export from cache', async ({ page, context, browserName }) => {
    expect(browserName).toBe('chromium');
    await open(page, samples()[0]);
    await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
    });
    await context.setOffline(true);
    await page.reload();
    await page.getByLabel('Name', { exact: true }).fill('Offline');
    await expect(page.locator('header [role=status]')).toHaveText('Saved');
    await button(page, 'Print preview').click();
    const download = page.waitForEvent('download');
    await button(page, 'Download PDF').click();
    expect((await download).suggestedFilename()).toBe('Offline.pdf');
    await page.locator('.brand').click();
    await expect(page.getByText('Offline', { exact: true })).toBeVisible();
    await context.setOffline(false);
});
test('touch marquee groups layers, resizes and rotates in single undo steps', async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, viewport: { width: 1024, height: 820 }, hasTouch: true });
    const d = blank('Group');
    d.elements = [
        { ...item('box', d.sheet), x: 5000, y: 5000, w: 10000, h: 10000 },
        { ...item('ellipse', d.sheet), x: 24000, y: 8000, w: 12000, h: 12000 },
    ];
    await open(page, d);
    const board = (await page.locator('.board').boundingBox())!;
    const drag = async (x: number, y: number, dx: number, dy: number) => {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y + dy, { steps: 4 });
        await page.mouse.up();
    };
    await drag(board.x - 5, board.y - 5, board.width + 10, board.height + 10);
    await button(page, 'Group').tap();
    await expect(button(page, 'Ungroup')).toBeVisible();
    for (const i of [1, 0]) {
        const handle = (await page.locator('.overlay circle').nth(i).boundingBox())!;
        const original = await page.locator('.hit').first().locator('..').getAttribute('transform');
        await drag(handle.x + 7, handle.y + 7, 42, 24);
        await expect(page.locator('.hit').first().locator('..')).not.toHaveAttribute('transform', original!);
        await button(page, 'Undo').tap();
        await expect(page.locator('.hit').first().locator('..')).toHaveAttribute('transform', original!);
    }
    await page.close();
});
test('profile scale and offsets survive reopening independently of design', async ({ page }) => {
    await open(page, samples()[0]);
    await button(page, 'Print preview').click();
    await page.locator('summary').filter({ hasText: 'Printer profile' }).click();
    await page.getByLabel('X (mm)').fill('1.5');
    await page.getByLabel('Scale %').fill('99');
    page.on('dialog', (dialog) => dialog.accept('Desk'));
    await button(page, 'Save').click();
    await expect(page.getByRole('combobox', { name: 'Printer profile' })).toHaveValue('Desk');
    await page.reload();
    await button(page, 'Print preview').click();
    await page.locator('summary').filter({ hasText: 'Printer profile' }).click();
    await page.getByRole('combobox', { name: 'Printer profile' }).selectOption('Desk');
    await expect(page.getByLabel('Scale %')).toHaveValue('99');
    await expect(page.getByLabel('X (mm)')).toHaveValue('1.5');
});

test('existing IndexedDB v1 stays readable until first save, failed writes can retry', async ({ page }) => {
    await page.goto('/sticker.svg');
    const d = blank('Legacy');
    d.version = 1;
    d.elements = [item('text', d.sheet, 'Čaj')];
    const id = await page.evaluate(async (design) => {
        const id = crypto.randomUUID();
        const r = indexedDB.open('sticker-gen', 1);
        await new Promise<void>((resolve, reject) => {
            r.onupgradeneeded = () => r.result.createObjectStore('projects', { keyPath: 'id' });
            r.onerror = () => reject(r.error);
            r.onsuccess = () => {
                const tx = r.result.transaction('projects', 'readwrite');
                tx.objectStore('projects').add({ id, revision: 1, updated: Date.now(), design, preset: false });
                tx.oncomplete = () => {
                    r.result.close();
                    resolve();
                };
            };
        });
        return id;
    }, d);
    await page.goto('/studio/' + id);
    await expect(page.locator('.board')).toContainText('Čaj');
    const current = () =>
        page.evaluate(
            async (key) =>
                new Promise<{ design: typeof d }>((resolve, reject) => {
                    const r = indexedDB.open('sticker-gen');
                    r.onsuccess = () => {
                        const read = r.result.transaction('projects').objectStore('projects').get(key);
                        read.onsuccess = () => {
                            r.result.close();
                            resolve(read.result);
                        };
                        read.onerror = () => reject(read.error);
                    };
                }),
            id,
        );
    expect((await current()).design).toEqual(d);
    await page.evaluate(() => {
        const put = Object.getOwnPropertyDescriptor(IDBObjectStore.prototype, 'put')!
            .value as typeof IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (...args) {
            if (this.name === 'projects') {
                IDBObjectStore.prototype.put = put;
                throw new DOMException('Full', 'QuotaExceededError');
            }
            return put.apply(this, args);
        };
    });
    await page.getByLabel('Name', { exact: true }).fill('Modern');
    await expect(page.locator('header [role=status]')).toHaveText('Storage full');
    expect((await current()).design).toEqual(d);
    await button(page, 'Try again').click();
    await expect(page.locator('header [role=status]')).toHaveText('Saved');
    expect((await current()).design).toEqual({ ...d, name: 'Modern', version: 2 });
});
test('100 retail labels on HERMA stock, partial first sheet and corrections', async ({ page }) => {
    const d = blank('Retail');
    d.elements = [item('text', d.sheet, '{price} Kč')];
    await open(page, d);
    await button(page, 'Sheet').click();
    await button(page, 'A4 catalog').click();
    await page.getByRole('dialog').getByLabel('Search').fill('8415');
    await button(page, 'Apply').click();
    await button(page, 'Design').click();
    await button(page, 'Batch data').click();
    await page
        .getByLabel('Paste data')
        .fill('price,sku\n' + Array.from({ length: 100 }, (_, i) => String(i + 10) + ',SKU' + i).join('\n'));
    await page.getByText('Use rows').click();
    await button(page, 'Print preview').click();
    await button(page, 'Skip position 1').click();
    await expect(page.locator('.pager')).toContainText('1 / 7');
    await expect(page.locator('[data-slot="1"]')).toContainText('10 Kč');
    await expect(button(page, 'Download PDF')).toBeEnabled();
});
test('bubble tea template, uploaded logo, type, QR and personal template', async ({ page }) => {
    await page.goto('/templates');
    await page.locator('.tile').filter({ hasText: 'Taro milk tea' }).click();
    await button(page, 'Use template').click();
    await page.locator('.layer button').filter({ hasText: 'TARO' }).click();
    await page.getByLabel('Font', { exact: true }).selectOption('Playfair Display');
    await page.locator('.editor input[type=file]').setInputFiles('public/icon-192.png');
    await expect(page.locator('.board image')).toHaveCount(1);
    await button(page, 'QR code').click();
    await expect(page.locator('.board image')).toHaveCount(2);
    await expect(page.locator('header [role=status]')).toHaveText('Saved');
    await button(page, 'More').click();
    await button(page, 'Save template').click();
    await expect(page.locator('dialog h2')).toHaveText('Saved');
    await page.goto('/templates');
    await page.getByLabel('Category').selectOption('Personal');
    await expect(page.locator('.tile')).toHaveCount(1);
    await expect(page.locator('.tile image')).toHaveCount(2);
});

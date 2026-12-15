import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { open, button } from './helpers';
import { blank, item } from '../../resources/js/sticker/model';

test('nested folders and multiple tags survive backup and independent restore', async ({ page }) => {
    const d = blank('Mint');
    d.elements = [item('text', d.sheet, 'Mint')];
    await open(page, d);
    await page.locator('.brand').click();
    await button(page, 'Organize').click();
    await button(page, 'Select all').click();
    page.once('dialog', (dlg) => dlg.accept('Tea/Green'));
    await button(page, 'Move').click();
    await expect(page.getByText('Tea/Green', { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await button(page, 'Select all').click();
    page.once('dialog', (dlg) => dlg.accept('spring, fresh'));
    await button(page, 'Tags').click();
    await expect(page.locator('.project-meta')).toContainText('#fresh');
    await page.getByLabel('Folder', { exact: true }).selectOption('Tea');
    await page.getByLabel('Tag', { exact: true }).selectOption('spring');
    await expect(page.locator('.project-meta')).toHaveCount(1);
    await page.goto('/backup');
    const download = page.waitForEvent('download');
    await button(page, 'Download library').click();
    const buffer = await readFile(await (await download).path());
    await page.locator('input[type=file]').setInputFiles({ name: 'library.zip', mimeType: 'application/zip', buffer });
    await button(page, 'Restore as copies').click();
    await expect(page.getByText('Restored', { exact: true })).toBeVisible();
    await page.goto('/');
    await expect(page.locator('.project-meta')).toHaveCount(2);
    await expect(page.locator('.project-meta').last()).toContainText('#spring');
});
test('browser with a version two library retains its projects after the upgrade', async ({ page }) => {
    await page.goto('/sticker.svg');
    await page.evaluate(
        async (design) =>
            new Promise<void>((resolve) => {
                const req = indexedDB.open('sticker-gen', 2);
                req.onupgradeneeded = () => {
                    const db = req.result;
                    for (const name of ['projects', 'assets', 'thumbs']) db.createObjectStore(name, { keyPath: 'id' });
                    db.createObjectStore('history', { keyPath: 'id' }).createIndex('owner', 'project');
                    db.createObjectStore('profiles', { keyPath: 'name' });
                    db.createObjectStore('preferences');
                };
                req.onsuccess = () => {
                    const tx = req.result.transaction('projects', 'readwrite');
                    tx.objectStore('projects').add({
                        id: crypto.randomUUID(),
                        design,
                        updated: Date.now() - 9 * 86400000,
                        revision: 1,
                        preset: false,
                    });
                    tx.oncomplete = () => {
                        req.result.close();
                        resolve();
                    };
                };
            }),
        blank('Old library'),
    );
    await page.goto('/');
    await expect(page.getByText('Old library', { exact: true })).toBeVisible();
    await button(page, 'Remind me later').click();
    await page.reload();
    await expect(page.getByText('Old library', { exact: true })).toBeVisible();
    await expect(button(page, 'Remind me later')).toHaveCount(0);
});

import { zipSync, strToU8 } from 'fflate';
test('legacy zip restores projects and rolls back if a later record cannot be written', async ({ page }) => {
    const manifest = {
        version: 1,
        projects: ['First', 'Second'].map((name) => ({
            id: crypto.randomUUID(),
            design: blank(name),
            preset: false,
            updated: Date.now(),
            revision: 1,
        })),
        history: [],
        profiles: [],
        preferences: {},
    };
    const buffer = Buffer.from(zipSync({ 'library.json': strToU8(JSON.stringify(manifest)) }));
    await page.goto('/backup');
    await page.locator('input[type=file]').setInputFiles({ name: 'legacy.zip', mimeType: 'application/zip', buffer });
    await page.evaluate(() => {
        const add = Object.getOwnPropertyDescriptor(IDBObjectStore.prototype, 'add')!
            .value as typeof IDBObjectStore.prototype.add;
        let count = 0;
        IDBObjectStore.prototype.add = function (...args) {
            if (this.name === 'projects' && ++count === 2) {
                IDBObjectStore.prototype.add = add;
                throw new DOMException('Full', 'QuotaExceededError');
            }
            return add.apply(this, args);
        };
    });
    await button(page, 'Restore as copies').click();
    await expect(page.getByText('Storage full', { exact: true })).toBeVisible();
    await button(page, 'Restore as copies').click();
    await expect(page.getByText('Restored', { exact: true })).toBeVisible();
    await page.goto('/');
    await expect(page.locator('.cards section .tile')).toHaveCount(2);
});
test('bulk copies retain shared images after purge and restore print configurations', async ({
    page,
    browser,
    baseURL,
}) => {
    const d = blank('Shared');
    const layer = item('image', d.sheet);
    if (layer.type !== 'image') throw Error();
    layer.asset = 'data:image/png;base64,' + (await readFile('public/icon-192.png')).toString('base64');
    d.elements = [layer];
    await open(page, d);
    await button(page, 'Print preview').click();
    await page.getByText('Print configurations', { exact: true }).click();
    page.once('dialog', (dlg) => dlg.accept('Copy test'));
    await button(page, 'Save configuration').click();
    await expect(page.getByLabel('Configuration', { exact: true })).toHaveValue('Copy test');
    await page.locator('.brand').click();
    await button(page, 'Organize').click();
    await button(page, 'Select all').click();
    await page.locator('.organize').getByRole('button', { name: 'Duplicate' }).click();
    await expect(page.locator('.cards section .tile')).toHaveCount(2);
    await page.locator('.select-project input').last().check();
    page.on('dialog', (dlg) => dlg.accept());
    await page.locator('.organize').getByRole('button', { name: 'Trash' }).click();
    await expect(page.locator('.cards section .tile')).toHaveCount(1);
    await page.goto('/trash');
    await button(page, 'Delete forever').click();
    await expect(button(page, 'Delete forever')).toHaveCount(0);
    await page.goto('/backup');
    const download = page.waitForEvent('download');
    await button(page, 'Download library').click();
    const buffer = await readFile(await (await download).path());
    const restored = await browser.newPage({ baseURL });
    await restored.goto('/backup');
    await restored
        .locator('input[type=file]')
        .setInputFiles({ name: 'shared.zip', mimeType: 'application/zip', buffer });
    await button(restored, 'Restore as copies').click();
    await expect(restored.getByText('Restored', { exact: true })).toBeVisible();
    await restored.goto('/');
    await restored.locator('.cards section .tile').click();
    await expect(restored.locator('.board image')).toHaveAttribute('href', /^data:image\/png/);
    await button(restored, 'Print preview').click();
    await restored.getByText('Print configurations', { exact: true }).click();
    await restored.getByLabel('Configuration', { exact: true }).selectOption('Copy test');
    await restored.close();
});

import { expect, type Page } from '@playwright/test';
import type { Design } from '../../resources/js/sticker/model';
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
export async function open(page: Page, d: Design) {
    await page.goto('/');
    await button(page, 'New design').click();
    await page.locator('dialog input[type=file]').setInputFiles({
        name: 'project.sticker.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(d)),
    });
    await expect(page.locator('.board')).toBeVisible();
}
export async function pdf(page: Page) {
    // Keep the prepared print subtree after the synchronous print dialog returns.
    await page.evaluate(() => {
        window.print = () => {
            const output = document.querySelector('.output')!;
            const snapshot = output.cloneNode(true) as HTMLElement;
            snapshot.id = 'snapshot';
            output.after(snapshot);
        };
    });
    await button(page, 'Print / PDF').click();
    await page.locator('#snapshot').waitFor({ state: 'attached' });
    await page.evaluate(async () => {
        await document.fonts.ready;
    });
    return page.pdf({ preferCSSPageSize: true, printBackground: true });
}

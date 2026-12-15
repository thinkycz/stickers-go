import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { type Design, slot, outside } from './model';
import { t } from './language';
import type { Page } from './jobs';
import type { Profile } from './Profiles';
import type { Finding } from './preflight';
export function useOutput({
    d,
    profile,
    pages,
    issue,
    current,
    record,
    cut,
    bleed,
    marks,
    dpi,
    transparent,
    calibration,
    findings,
}: {
    d: Design;
    profile: Profile;
    pages: Page[];
    issue: string;
    current: number;
    record: number;
    cut: boolean;
    bleed: number;
    marks: boolean;
    dpi: number;
    transparent: boolean;
    calibration: boolean;
    findings: Finding[] | null;
}) {
    const { dx, dy, scale } = profile,
        s = d.sheet;
    const [progress, tick] = useState<number | null>(null),
        [busy, wait] = useState(false),
        [error, fail] = useState('');
    const controller = useRef<AbortController | null>(null);
    useEffect(() => () => controller.current?.abort(), []);
    const area = useRef<HTMLDivElement>(null);
    async function output(format: 'pdf' | 'label' | 'sheet') {
        if (issue || !pages.length || progress !== null || !acknowledge()) return;
        const abort = new AbortController();
        controller.current = abort;
        fail('');
        tick(0);
        try {
            const { makeFile } = await import('./output');
            const selected =
                format === 'pdf'
                    ? pages
                    : format === 'label'
                      ? [[pages[current][record] ?? pages[current][0]]]
                      : [pages[current]];
            const file = await makeFile({
                ...profile,
                d,
                pages: selected,
                cut,
                bleed,
                marks,
                format,
                dpi,
                transparent,
                progress: tick,
                signal: abort.signal,
            });
            if (abort.signal.aborted) return;
            const link = document.createElement('a');
            link.download = d.name + (format === 'pdf' ? '.pdf' : '.png');
            link.href = URL.createObjectURL(file);
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        } catch (err) {
            if (!abort.signal.aborted) {
                console.error(err);
                fail('Export failed');
            }
        } finally {
            tick(null);
        }
    }
    const last = slot(s, s.cols * s.rows - 1);
    const clippedLayer = d.elements.find((e) => !e.hidden && outside(e, s));
    const overflow =
        (s.left * scale) / 100 + dx * 1000 < 0 ||
        (s.top * scale) / 100 + dy * 1000 < 0 ||
        ((last.x + s.sw) * scale) / 100 + dx * 1000 > s.w ||
        ((last.y + s.sh) * scale) / 100 + dy * 1000 > s.h ||
        (!calibration && !!clippedLayer);
    function acknowledge() {
        return calibration || (!overflow && !findings?.length) || confirm(t('Review warnings. Continue with output?'));
    }
    async function print() {
        if (issue || busy || progress !== null || !acknowledge()) return;
        fail('');
        flushSync(() => wait(true));
        try {
            const root = area.current!;
            await new Promise((resolve) => requestAnimationFrame(resolve));
            await document.fonts.ready;
            const sources = new Set(Array.from(root.querySelectorAll('image'), (n) => n.getAttribute('href')!));
            const queue = [...sources];
            await Promise.all(
                Array.from({ length: 8 }, async () => {
                    while (queue.length) {
                        const image = new Image();
                        image.src = queue.pop()!;
                        await image.decode();
                    }
                }),
            );
            const clipped = Array.from(root.querySelectorAll<SVGTextElement>('text')).some((n) => {
                const b = n.getBBox();
                return b.width > Number(n.dataset.width) + 5 || b.height > Number(n.dataset.height) + 5;
            });
            if (clipped && !overflow && !findings?.length && !confirm(t('Content may be clipped. Print anyway?')))
                return;
            if (root.isConnected) window.print();
        } catch {
            fail('Could not prepare images.');
        } finally {
            wait(false);
        }
    }
    return { area, print, output, controller, busy, progress, error, overflow, clippedLayer };
}

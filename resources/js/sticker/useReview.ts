import { useEffect, useState } from 'react';
import { type Finding, review } from './preflight';
import { family, linesFor } from './Artwork';
import { substitute } from './batch';

export function useReview(d: Parameters<typeof review>[0], pages: Parameters<typeof review>[1], skip: boolean) {
    const [report, set] = useState<{ pages: typeof pages; findings: Finding[] }>();
    useEffect(() => {
        if (skip) return;
        let cancelled = false;
        const worker = new Worker(new URL('./review.worker.ts', import.meta.url), { type: 'module' });
        const analysis = new Promise<Finding[]>((resolve, reject) => {
            worker.onmessage = (event: MessageEvent<Finding[]>) => resolve(event.data);
            worker.onerror = reject;
            worker.postMessage([d, pages]);
        });
        async function run() {
            const warnings: Finding[] = [];
            const ctx = document.createElement('canvas').getContext('2d')!;
            for (const e of d.elements) {
                if (cancelled) return;
                if (e.hidden) continue;
                if (e.type === 'image') {
                    const image = new Image();
                    image.src = String(e.asset);
                    try {
                        await image.decode();
                        if (
                            (Math.min(image.naturalWidth / e.w, image.naturalHeight / e.h) * 25400) / (e.crop ?? 1) <
                            200
                        )
                            warnings.push({
                                page: 0,
                                index: '1',
                                id: e.id,
                                message: 'Low image resolution',
                                block: false,
                            });
                    } catch {
                        warnings.push({ page: 0, index: '1', id: e.id, message: 'Missing image', block: true });
                    }
                }
                if (e.type === 'text') {
                    const style = e.weight + ' 100px ' + family(e.font);
                    await document.fonts.load(style, 'Žluťoučký Việt ' + e.value);
                    ctx.font = style;
                    const pt = (e.size * 25400) / 72;
                    outer: for (const [page, cells] of pages.entries())
                        for (const { fields } of cells) {
                            const lines = linesFor(e, substitute(e.value, fields));
                            if (
                                ((lines.length - 1) * e.leading + 1) * pt > e.h ||
                                lines.some(
                                    (l) =>
                                        (ctx.measureText(l).width * pt) / 100 +
                                            ((e.tracking ?? 0) * l.length * 25400) / 72 >
                                        e.w + 5,
                                )
                            ) {
                                warnings.push({
                                    page,
                                    index: fields.index,
                                    id: e.id,
                                    message: 'Text overflow',
                                    block: false,
                                });
                                break outer;
                            }
                        }
                }
            }
            const findings = [...(await analysis), ...warnings];
            if (!cancelled) set({ pages, findings });
        }
        void run().catch(() => {
            if (!cancelled)
                set({ pages, findings: [{ id: '', page: 0, index: '', message: 'Review failed', block: true }] });
        });
        return () => {
            cancelled = true;
            worker.terminate();
        };
    }, [d, pages, skip]);
    return skip ? [] : report?.pages === pages ? report.findings : null;
}

import { useEffect, useState } from 'react';
import { type Finding, review } from './preflight';
import { family, layoutText } from './Artwork';
import { substitute } from './batch';

export function useReview(
    d: Parameters<typeof review>[0],
    pages: Parameters<typeof review>[1],
    skip: boolean,
    safe = 0,
) {
    const [report, set] = useState<{ pages: typeof pages; safe: number; findings: Finding[] }>();
    useEffect(() => {
        if (skip) return;
        let cancelled = false;
        const worker = new Worker(new URL('./review.worker.ts', import.meta.url), { type: 'module' });
        const analysis = new Promise<Finding[]>((resolve, reject) => {
            worker.onmessage = (event: MessageEvent<Finding[]>) => resolve(event.data);
            worker.onerror = reject;
            worker.postMessage([
                { ...d, elements: d.elements.map((e) => (e.type === 'image' ? { ...e, asset: '' } : e)) },
                pages,
                safe,
            ]);
        });
        async function run() {
            const warnings: Finding[] = [];
            let last = performance.now();
            function imageIssue(id: string, message: string, block: boolean) {
                for (const [page, cells] of pages.entries())
                    for (const { source, fields } of cells)
                        warnings.push({ page, index: fields.index, id, message, block, source });
            }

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
                            imageIssue(e.id, 'Low image resolution', false);
                    } catch {
                        imageIssue(e.id, 'Missing image', true);
                    }
                }
                if (e.type === 'text') {
                    const style = e.weight + ' 100px ' + family(e.font);
                    await document.fonts.load(style, 'Žluťoučký Việt ' + e.value);
                    for (const [page, cells] of pages.entries())
                        for (const { fields, source } of cells) {
                            if (performance.now() - last > 12) {
                                await new Promise((r) => setTimeout(r, 0));
                                if (cancelled) return;
                                last = performance.now();
                            }
                            if (layoutText(e, substitute(e.value, fields)).overflow) {
                                warnings.push({
                                    page,
                                    index: fields.index,
                                    source,
                                    id: e.id,
                                    message: 'Text overflow',
                                    block: false,
                                });
                            }
                        }
                }
            }
            const findings = [...(await analysis), ...warnings];
            if (!cancelled) set({ pages, safe, findings });
        }
        void run().catch(() => {
            if (!cancelled)
                set({ pages, safe, findings: [{ id: '', page: 0, index: '', message: 'Review failed', block: true }] });
        });
        return () => {
            cancelled = true;
            worker.terminate();
        };
    }, [d, pages, skip, safe]);
    return skip ? [] : report?.pages === pages && report.safe === safe ? report.findings : null;
}

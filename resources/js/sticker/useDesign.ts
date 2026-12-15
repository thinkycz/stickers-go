import { useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { type Design } from './model';
import { checkedDesign, save, project, type Project } from './library';
import { failure } from './records';
import { history } from './history';
import { t } from './language';

export function useDesign(initial: Project) {
    const [d, set] = useState(initial.design),
        [status, report] = useState(initial.revision ? 'Saved' : 'Save failed');
    const [stack] = useState(history);
    const record = useRef(initial),
        latest = useRef(initial.design),
        queue = useRef(Promise.resolve(true)),
        timer = useRef<number>(0);
    function enqueue(mode: 'save' | 'copy' | 'checkpoint', name?: string) {
        clearTimeout(timer.current);
        const snapshot = latest.current;
        queue.current = queue.current.then(async () => {
            if (mode === 'save' && record.current.revision && latest.current === record.current.design) return true;
            report('Saving…');
            try {
                if (mode === 'copy') {
                    const source = latest.current;
                    record.current = await save(project({ ...source, name: source.name.slice(0, 115) + ' copy' }));
                    if (source === latest.current) {
                        latest.current = record.current.design;
                        set(latest.current);
                    }
                }
                if (mode === 'checkpoint')
                    record.current = await save({ ...record.current, design: snapshot }, false, name);
                while (!record.current.revision || latest.current !== record.current.design)
                    record.current = await save({ ...record.current, design: latest.current });
                report('Saved');
                if (mode === 'copy') router.visit('/studio/' + record.current.id);
                return true;
            } catch (err) {
                report(failure(err));
                return false;
            }
        });
        return queue.current;
    }
    const flush = () => enqueue('save');
    const saveCopy = () => enqueue('copy');
    const checkpoint = (name: string) => enqueue('checkpoint', name);
    function commit(next: Design, before: Design | null = d) {
        try {
            checkedDesign(next, false, true);
        } catch (err) {
            set(latest.current);
            alert(String(err));
            return;
        }
        if (before) stack.push(before);
        set(next);
        latest.current = next;
        report('Saving…');
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => void flush(), 300);
    }
    function undo(redo = false) {
        const next = stack.move(d, redo);
        if (next !== d) commit(next, null);
    }
    useEffect(() => {
        function dirty() {
            return latest.current !== record.current.design || !record.current.revision;
        }
        function warn(e: BeforeUnloadEvent) {
            if (dirty()) e.preventDefault();
        }
        function persist() {
            if (dirty() && document.hidden) void flush();
        }
        const off = router.on('before', () => {
            if (dirty() && !confirm(t('Leave without saving?'))) return false;
        });
        window.addEventListener('beforeunload', warn);
        document.addEventListener('visibilitychange', persist);
        return () => {
            off();
            clearTimeout(timer.current);
            window.removeEventListener('beforeunload', warn);
            document.removeEventListener('visibilitychange', persist);
        };
    }, []);
    return { checkpoint, d, commit, preview: set, status, flush, saveCopy, undo, stack };
}

import { useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { type Design } from './model';
import { Conflict, save, project, type Project } from './library';
import { history } from './history';
import { t } from './language';

export function useDesign(initial: Project) {
    const [d, set] = useState(initial.design),
        [status, report] = useState(initial.revision ? 'Saved' : 'Save failed');
    const [stack] = useState(history);
    const record = useRef(initial),
        latest = useRef(initial.design),
        saving = useRef(false),
        timer = useRef<number>(0);
    async function flush() {
        clearTimeout(timer.current);
        if (saving.current || (record.current.revision && latest.current === record.current.design)) return;
        saving.current = true;
        report('Saving…');
        try {
            do {
                record.current = await save({ ...record.current, design: latest.current });
            } while (latest.current !== record.current.design);
            report('Saved');
        } catch (error) {
            report(error instanceof Conflict ? 'Newer version' : 'Save failed');
        } finally {
            saving.current = false;
        }
    }
    async function saveCopy() {
        if (saving.current) return;
        clearTimeout(timer.current);
        saving.current = true;
        report('Saving…');
        try {
            const snapshot = latest.current;
            const copy = await save(project({ ...snapshot, name: snapshot.name.slice(0, 115) + ' copy' }));
            record.current = copy;
            if (snapshot === latest.current) {
                latest.current = copy.design;
                set(copy.design);
            }
        } catch {
            report('Save failed');
            return;
        } finally {
            saving.current = false;
        }
        await flush();
        if (record.current.design === latest.current) {
            report('Saved');
            router.visit('/studio/' + record.current.id);
        }
    }
    async function checkpoint(name: string) {
        clearTimeout(timer.current);
        while (saving.current) await new Promise((r) => setTimeout(r, 25));
        saving.current = true;
        try {
            record.current = await save({ ...record.current, design: latest.current }, false, name);
            report('Saved');
            return true;
        } catch (err) {
            report(err instanceof Conflict ? 'Newer version' : 'Save failed');
            return false;
        } finally {
            saving.current = false;
            if (latest.current !== record.current.design && record.current.revision > 0) void flush();
        }
    }
    function commit(next: Design, before: Design | null = d) {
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

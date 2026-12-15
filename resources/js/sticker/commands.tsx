import { useLayoutEffect, useRef, useState } from 'react';
import { type Design, type Item, item } from './model';
import { expand } from './geometry';
import { t } from './language';
import { Modal } from './ui';
type Context = {
    d: Design;
    ids: string[];
    setIds: (ids: string[]) => void;
    commit: (d: Design) => void;
    mode: string;
    modeChange: (mode: string) => void;
    modal: string;
    show: (s: string) => void;
    setPanel: (b: boolean) => void;
    undo: (redo?: boolean) => void;
    flush: () => Promise<boolean>;
};
export function useCommands({ d, ids, setIds, commit, mode, modeChange, modal, show, setPanel, undo, flush }: Context) {
    const clipboard = useRef<Item[]>([]);
    const selected = d.elements.filter((e) => ids.includes(e.id));
    function add(items: Item[]) {
        if (items.length + d.elements.length > 100) {
            alert(t('Maximum 100 layers'));
            return;
        }
        if (!items.length) return;
        commit({ ...d, elements: [...d.elements, ...items] });
        select(items.map((x) => x.id));
    }
    function select(values: string[]) {
        setIds(expand(d.elements, values).concat(values.filter((id) => !d.elements.some((e) => e.id === id))));
    }
    function duplicate(items = selected) {
        const groups = new Map(items.map((e) => [e.group, crypto.randomUUID()]));
        add(
            items.map((e) => ({
                ...e,
                id: crypto.randomUUID(),
                group: e.group ? groups.get(e.group) : undefined,
                x: e.x + 1000,
                y: e.y + 1000,
                locked: false,
            })),
        );
    }
    function action(k: string) {
        if (k === 'Duplicate') return duplicate();
        if (k === 'Delete') return remove();
        if (k === 'Copy') {
            clipboard.current = selected;
            return;
        }
        if (k === 'Paste') return duplicate(clipboard.current);
        if (!selected.length || (selected.some((e) => e.locked) && ['Forward', 'Backward', 'Group'].includes(k)))
            return;
        const rest = d.elements.filter((e) => !ids.includes(e.id));
        if (k === 'Forward' || k === 'Backward') {
            commit({ ...d, elements: k === 'Forward' ? [...rest, ...selected] : [...selected, ...rest] });
            return;
        }
        const group =
            selected[0].group && selected.every((e) => e.group === selected[0].group) ? undefined : crypto.randomUUID();
        commit({
            ...d,
            elements: d.elements.map((e) =>
                !ids.includes(e.id) ? e : k === 'Group' ? { ...e, group } : { ...e, locked: k === 'Lock' },
            ),
        });
    }
    function remove() {
        if (selected.length) {
            commit({ ...d, elements: d.elements.filter((e) => e.locked || !ids.includes(e.id)) });
            select([]);
        }
    }
    function insert(kind: Item['type'] | 'qr') {
        const e = item(kind === 'qr' ? 'code' : kind, d.sheet, t('Label'));
        if (kind === 'qr' && e.type === 'code') {
            e.format = 'qrcode';
            e.w = e.h = Math.min(e.w, e.h);
            e.x = Math.floor((d.sheet.sw - e.w) / 2);
        }
        add([e]);
    }
    useLayoutEffect(() => {
        function key(ev: KeyboardEvent) {
            if (modal || document.querySelector('dialog[open]')) return;
            const k = ev.key.toLowerCase(),
                cmd = ev.ctrlKey || ev.metaKey;
            if (cmd && k === 's') {
                if (ev.target instanceof HTMLElement && ev.target.matches('.board textarea,input[type=number]'))
                    ev.target.blur();
                ev.preventDefault();
                void flush();
                return;
            }
            if (cmd && k === 'p') {
                ev.preventDefault();
                modeChange('Print preview');
                return;
            }
            if (ev.target instanceof HTMLElement && ev.target.closest('input,textarea,select,[contenteditable]'))
                return;
            if (cmd && k === 'k') {
                ev.preventDefault();
                show('commands');
                return;
            }
            if (k === 'escape') {
                select([]);
                setPanel(false);
                return;
            }
            if (cmd && k === 'z') {
                ev.preventDefault();
                undo(ev.shiftKey);
                return;
            }
            if (mode !== 'Design') return;
            if (cmd && k === 'g' && selected.length > 1) {
                ev.preventDefault();
                action('Group');
                return;
            }
            if (cmd && ['c', 'v', 'a', 'd'].includes(k)) {
                ev.preventDefault();
                if (k === 'c') action('Copy');
                if (k === 'v') action('Paste');
                if (k === 'a') select(d.elements.filter((e) => !e.hidden).map((e) => e.id));
                if (k === 'd') duplicate();
            } else if (k === 'delete' || k === 'backspace') {
                ev.preventDefault();
                remove();
            } else if (k.startsWith('arrow') && selected.length) {
                ev.preventDefault();
                const n = ev.shiftKey ? 1000 : 100;
                commit({
                    ...d,
                    elements: d.elements.map((e) =>
                        e.locked || !ids.includes(e.id)
                            ? e
                            : {
                                  ...e,
                                  x: e.x + (k === 'arrowright' ? n : k === 'arrowleft' ? -n : 0),
                                  y: e.y + (k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0),
                              },
                    ),
                });
            }
        }
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    });

    return {
        add,
        select,
        duplicate,
        remove,
        insert,
        action,
        canPaste: !!clipboard.current.length && clipboard.current.length + d.elements.length <= 100,
    };
}
export type Command = [string, () => void, string?, boolean?];
export function Palette({ commands, close }: { commands: Command[]; close: () => void }) {
    const [search, set] = useState('');
    const rows = commands.filter(([label, , key]) =>
        (t(label) + ' ' + (key ?? '')).toLowerCase().includes(search.toLowerCase()),
    );
    function run(cmd: Command) {
        close();
        cmd[1]();
    }
    return (
        <Modal title="Commands" close={close}>
            <input
                type="search"
                data-initial-focus
                aria-label={t('Search')}
                placeholder={t('Search')}
                value={search}
                onChange={(ev) => set(ev.target.value)}
                onKeyDown={(ev) => {
                    const first = rows.find((c) => !c[3]);
                    if (ev.key === 'Enter' && first) run(first);
                }}
            />
            <div className="command-list">
                {rows.map((c) => (
                    <button key={c[0]} disabled={c[3]} onClick={() => run(c)}>
                        {t(c[0])}
                        <kbd>{c[2]}</kbd>
                    </button>
                ))}
            </div>
        </Modal>
    );
}

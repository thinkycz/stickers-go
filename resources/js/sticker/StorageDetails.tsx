import { useEffect, useState } from 'react';
import { database, imageRefs, thumbnail } from './records';
import { preference, t } from './language';

function bytes(value: unknown) {
    return new Blob([JSON.stringify(value)]).size;
}
function size(n: number) {
    return n < 1048576 ? Math.ceil(n / 1024) + ' KiB' : (n / 1048576).toFixed(2) + ' MiB';
}
async function inventory() {
    const db = await database();
    try {
        const tx = db.transaction(['projects', 'assets', 'history', 'thumbs']);
        const projects = await tx.objectStore('projects').getAll(),
            history = await tx.objectStore('history').getAll();
        const images = [];
        let storage = 0;
        const owners = new Map<string, Set<string>>();
        for (const p of [...projects, ...history]) {
            for (const ref of imageRefs([p])) {
                if (!owners.has(ref)) owners.set(ref, new Set());
                owners.get(ref)!.add('project' in p ? p.project : p.id);
            }
        }
        let cursor = await tx.objectStore('assets').openCursor();
        while (cursor) {
            const { src, id } = cursor.value;
            const users = projects.filter((p) => owners.get(id)?.has(p.id) && !p.asset);
            const data = src.slice(src.indexOf(',') + 1);
            images.push({
                id,
                bytes: Math.floor(((data.length - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0)) * 3) / 4),
                names: users.map((p) => p.design.name),
                unused: !owners.has(id),
            });
            storage += src.length + ((await tx.objectStore('thumbs').get(id))?.src.length ?? 0);
            cursor = await cursor.continue();
        }
        return {
            images,
            counts: {
                Images: storage,
                Projects: bytes(projects.filter((p) => !p.deleted)),
                History: bytes(history),
                Trash: bytes(projects.filter((p) => p.deleted)),
            },
        };
    } finally {
        db.close();
    }
}
export function StorageDetails() {
    const [info, set] = useState<Awaited<ReturnType<typeof inventory>>>();
    const last = Number(preference('lastBackup'));
    useEffect(() => {
        void inventory()
            .then(set)
            .catch(() => {});
    }, []);
    return (
        <section>
            <p>
                {t('Last backup')} · {last ? new Date(last).toLocaleString() : t('Never')}
            </p>
            {info && (
                <details>
                    <summary>{t('Estimated storage')}</summary>
                    {Object.entries(info.counts).map(([label, n]) => (
                        <p key={label}>
                            {t(label)} · {size(n)}
                        </p>
                    ))}
                    <p>{t('Shared images are counted once.')}</p>
                </details>
            )}
        </section>
    );
}
async function cleanup() {
    const db = await database();
    try {
        const tx = db.transaction(['projects', 'assets', 'thumbs', 'history'], 'readwrite');
        const used = imageRefs([
            ...(await tx.objectStore('projects').getAll()),
            ...(await tx.objectStore('history').getAll()),
        ]);
        for (const id of await tx.objectStore('assets').getAllKeys())
            if (!used.has(id)) {
                await tx.objectStore('assets').delete(id);
                await tx.objectStore('thumbs').delete(id);
            }
        await tx.done;
    } finally {
        db.close();
    }
}
export function ImageInventory() {
    const [info, set] = useState<Awaited<ReturnType<typeof inventory>>>();
    const [dimensions, show] = useState<Record<string, string>>({});
    async function inspect(id: string) {
        const db = await database();
        try {
            const file = await db.get('assets', id);
            if (!file) return;
            const img = new Image();
            img.src = file.src;
            await img.decode();
            show((old) => ({ ...old, [id]: img.naturalWidth + ' × ' + img.naturalHeight + ' px' }));
        } finally {
            db.close();
        }
    }
    useEffect(() => {
        void inventory()
            .then(set)
            .catch(() => {});
    }, []);
    if (!info?.images.length) return null;
    const orphaned = info.images.filter((i) => i.unused);
    return (
        <section>
            <h3>
                {t('Images')} · {size(info.counts.Images)}
            </h3>
            <p>{t('Projects, trash and checkpoints protect referenced images.')}</p>
            {orphaned.length > 0 && (
                <button
                    onClick={() => {
                        if (confirm(t('Delete forever') + '?'))
                            void cleanup()
                                .then(inventory)
                                .then(set)
                                .catch(() => alert(t('Save failed')));
                    }}
                >
                    {t('Remove unreferenced images')} · {size(orphaned.reduce((n, a) => n + a.bytes, 0))}
                </button>
            )}
            {info.images.map((img) => (
                <details
                    key={img.id}
                    onToggle={(ev) => {
                        if (ev.currentTarget.open && !dimensions[img.id])
                            void inspect(img.id).catch(() => alert(t('Missing image')));
                    }}
                >
                    <summary>
                        {thumbnail(img.id) !== img.id && <img src={thumbnail(img.id)} width={44} alt="" />}{' '}
                        {size(img.bytes)} · {img.names.length ? t('Projects') + ' ' + img.names.length : t('Unused')}
                    </summary>
                    <p>
                        {dimensions[img.id]} · {img.names.join(', ')}
                    </p>
                </details>
            ))}
        </section>
    );
}

import { t, preference, remember } from './language';
import { openDB, type DBSchema } from 'idb';
import type { Design } from './model';
import { checkedDesign, type Project } from './library';
import type { Profile } from './Profiles';

export type Checkpoint = { id: string; project: string; date: number; name: string; design: Design };
export type Asset = { id: string; src: string };
import type { Configuration } from './jobs';
interface Library extends DBSchema {
    jobs: { key: string; value: Configuration };
    projects: { key: string; value: Project };
    assets: { key: string; value: Asset };
    thumbs: { key: string; value: Asset };
    profiles: { key: string; value: Profile };
    history: { key: string; value: Checkpoint; indexes: { owner: string } };
    preferences: { key: string; value: string };
}
export function database() {
    return openDB<Library>('sticker-gen', 3, {
        blocked() {
            window.dispatchEvent(new Event('storage-blocked'));
        },
        upgrade(db, old) {
            if (old < 3) db.createObjectStore('jobs', { keyPath: 'name' });
            if (old < 1) db.createObjectStore('projects', { keyPath: 'id' });
            if (old < 2) {
                db.createObjectStore('profiles', { keyPath: 'name' });
                db.createObjectStore('history', { keyPath: 'id' }).createIndex('owner', 'project');
                db.createObjectStore('preferences');
                db.createObjectStore('assets', { keyPath: 'id' });
                db.createObjectStore('thumbs', { keyPath: 'id' });
            }
        },
    });
}
export function changed() {
    if (!preference('dirtySince')) remember('dirtySince', String(Date.now()));
    remember('lastChange', String(Date.now()));
}
export async function profiles() {
    const db = await database();
    try {
        return await db.getAll('profiles');
    } finally {
        db.close();
    }
}
export async function storeProfile(p: Profile, remove: boolean) {
    const db = await database();
    try {
        if (remove) await db.delete('profiles', p.name);
        else await db.put('profiles', p);
        changed();
    } finally {
        db.close();
    }
}
const previews = new Map<string, string>();
export function thumbnail(ref: string) {
    return previews.get(ref) ?? ref;
}
export async function loadThumbnails(records: { design: Design }[]) {
    const db = await database();
    try {
        for (const id of imageRefs(records)) {
            if (!previews.has(id)) {
                const thumb = await db.get('thumbs', id);
                if (thumb) previews.set(id, thumb.src);
            }
        }
    } finally {
        db.close();
    }
}
export async function readLibrary() {
    const db = await database();
    try {
        const projects = await db.getAll('projects');
        const refs = imageRefs(projects);
        const thumbs = await Promise.all([...refs].map((id) => db.get('thumbs', id)));
        previews.clear();
        for (const a of thumbs) if (a) previews.set(a.id, a.src);
        return projects.sort((a, b) => b.updated - a.updated);
    } finally {
        db.close();
    }
}
export async function loadDesign(d: Design): Promise<Design> {
    const db = await database();
    try {
        const cache = new Map<string, Promise<Asset | undefined>>();
        const elements = await Promise.all(
            d.elements.map(async (e) => {
                if (e.type !== 'image' || !String(e.asset).startsWith('asset:')) return e;
                const id = String(e.asset);
                if (!cache.has(id)) cache.set(id, db.get('assets', id));
                const file = await cache.get(id);
                if (!file) throw new MissingImage();
                const decoded = { ...e, asset: file.src };
                elementHashes.set(decoded, { src: file.src, id });
                return decoded;
            }),
        );
        return { ...d, version: d.version === 3 ? 3 : 2, elements };
    } finally {
        db.close();
    }
}
const elementHashes = new WeakMap<object, { src: string; id: string }>();
const hashes = new Map<string, Promise<string>>();
let hashBytes = 0;
export function assetId(src: string) {
    const cached = hashes.get(src);
    if (cached) return cached;
    const promise = hashImage(src);
    hashes.set(src, promise);
    void promise.catch(() => {
        if (hashes.get(src) === promise) {
            hashes.delete(src);
            hashBytes -= src.length;
        }
    });
    hashBytes += src.length;
    while (hashBytes > 32000000) {
        const first = hashes.keys().next().value!;
        hashBytes -= first.length;
        hashes.delete(first);
    }
    return promise;
}
async function hashImage(src: string) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(src));
    return 'asset:' + Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
}
export async function smallImage(src: string) {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas'),
        scale = Math.min(1, 180 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL();
}
async function pack(d: Design) {
    const assets = new Map<string, string>();
    const elements = await Promise.all(
        d.elements.map(async (e) => {
            if (e.type !== 'image' || typeof e.asset !== 'string' || !e.asset.startsWith('data:')) return e;
            const known = elementHashes.get(e);
            const id = known?.src === e.asset ? known.id : await assetId(e.asset);
            elementHashes.set(e, { src: e.asset, id });
            assets.set(id, e.asset);
            return { ...e, asset: id };
        }),
    );
    return { assets, design: checkedDesign({ ...d, elements }, 'packed') };
}
export class MissingImage extends Error {}
export class Conflict extends Error {}
export function failure(err: unknown) {
    if (err instanceof Conflict) return 'Newer version';
    if (err instanceof Error) {
        if (err.name === 'QuotaExceededError') return 'Storage full';
        if (
            ['SecurityError', 'InvalidStateError', 'NotAllowedError'].includes(err.name) ||
            err.message.includes('Storage unavailable')
        )
            return 'Storage unavailable';
    }
    return 'Save failed';
}
export async function save(p: Project, remove = false, checkpoint?: string) {
    const db = await database();
    try {
        const { assets, design } = await pack(p.design);

        const files: Asset[] = [],
            thumbs: Asset[] = [];
        for (const [id, src] of assets)
            if (!(await db.getKey('assets', id))) {
                files.push({ id, src });
                thumbs.push({ id, src: await smallImage(src) });
            }
        const tx = db.transaction(['projects', 'assets', 'thumbs', 'history'], 'readwrite');
        try {
            const projects = tx.objectStore('projects'),
                history = tx.objectStore('history');
            const previous = await projects.get(p.id);
            if ((previous?.revision ?? 0) !== p.revision) throw new Conflict();
            const now = Date.now(),
                next = {
                    ...p,
                    created: previous?.created ?? previous?.updated ?? now,
                    revision: p.revision + 1,
                    updated: now,
                    deleted: remove ? now : p.deleted,
                };
            const prior = await history.index('owner').getAll(p.id);
            const auto = prior.filter((r) => !r.name).sort((a, b) => b.date - a.date);
            const named = prior.filter((r) => r.name).sort((a, b) => b.date - a.date);
            if (!p.preset && !p.asset && !remove && !p.deleted && !previous?.deleted) {
                const add = (name: string, snapshot: Design) =>
                    history.put({ id: crypto.randomUUID(), date: now, name, design: snapshot, project: p.id });
                if (checkpoint !== undefined) {
                    await add(checkpoint, design);
                    for (const old of named.slice(9)) await history.delete(old.id);
                } else if (
                    previous &&
                    (!auto[0] || now - auto[0].date >= 300000) &&
                    JSON.stringify(previous.design) !== JSON.stringify(design)
                ) {
                    await add('', previous.design);
                    for (const old of auto.slice(19)) await history.delete(old.id);
                }
            }
            for (const id of imageRefs([{ design }])) {
                if (!files.some((a) => a.id === id) && !(await tx.objectStore('assets').getKey(id))) {
                    const src = assets.get(id);
                    if (!src) throw Error(t('Missing image'));
                    files.push({ id, src });
                }
            }
            for (const a of files) await tx.objectStore('assets').put(a);
            for (const a of thumbs) await tx.objectStore('thumbs').put(a);
            await projects.put({ ...next, design });
            const retained = imageRefs([{ design }, ...(await history.index('owner').getAll(p.id))]);
            const candidates = [...imageRefs(previous ? [previous, ...prior] : prior)].filter(
                (id) => !retained.has(id),
            );
            if (candidates.length) {
                const used = imageRefs([...(await projects.getAll()), ...(await history.getAll())]);
                for (const id of candidates)
                    if (!used.has(id)) {
                        await tx.objectStore('assets').delete(id);
                        await tx.objectStore('thumbs').delete(id);
                    }
            }
            await tx.done;
            changed();
            for (const a of thumbs) if (a) previews.set(a.id, a.src);
            return next;
        } catch (err) {
            try {
                tx.abort();
            } catch {
                /* Already aborted by IndexedDB. */
            }
            await tx.done.catch(() => {});
            throw err;
        }
    } finally {
        db.close();
    }
}
export async function versions(id: string) {
    const db = await database();
    try {
        return (await db.getAllFromIndex('history', 'owner', id)).sort((a, b) => b.date - a.date);
    } finally {
        db.close();
    }
}
export function imageRefs(records: { design: Design }[]) {
    return new Set(
        records.flatMap(({ design }) =>
            design.elements.flatMap((e) =>
                e.type === 'image' && String(e.asset).startsWith('asset:') ? [String(e.asset)] : [],
            ),
        ),
    );
}
export async function purge(p: Project) {
    const db = await database();
    try {
        const tx = db.transaction(['history', 'projects', 'assets', 'thumbs'], 'readwrite');
        const store = tx.objectStore('projects'),
            h = tx.objectStore('history');
        const old = await store.get(p.id);
        if (!old?.deleted || old.revision !== p.revision) throw new Conflict();
        await store.delete(p.id);
        for (const id of await h.index('owner').getAllKeys(p.id)) await h.delete(id);
        const used = new Set(
            (await store.getAll())
                .map((x) => x.design)
                .concat((await h.getAll()).map((x) => x.design))
                .flatMap((d) => d.elements.flatMap((e) => (e.type === 'image' ? [e.asset] : []))),
        );
        for (const id of await tx.objectStore('assets').getAllKeys())
            if (!used.has(id)) {
                await tx.objectStore('assets').delete(id);
                await tx.objectStore('thumbs').delete(id);
            }
        await tx.done;
        changed();
    } finally {
        db.close();
    }
}
export async function list() {
    const projects = await readLibrary();
    const expired = projects.filter((p) => p.deleted && p.deleted < Date.now() - 30 * 86400000);
    for (const p of expired) await purge(p);
    return projects.filter((p) => !expired.includes(p));
}

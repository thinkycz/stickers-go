import { zip, unzip, strToU8, strFromU8, type Unzipped } from 'fflate';
import { z } from 'zod';
import { changed, imageRefs, database, assetId, smallImage } from './records';
import { checkImage, documentSchema, type Project } from './library';
import { type Design } from './model';
import { preference, remember } from './language';

import { configuration } from './jobs';
const settings = ['colors', 'templates', 'stock', 'theme', 'lang', 'frequency'];
const id = z.uuid();
const date = z.int().nonnegative();
const header = z.strictObject({
    version: z.union([z.literal(1), z.literal(2)]),
    jobs: z.array(configuration).default([]),
    projects: z.array(
        z.strictObject({
            id,
            revision: z.int().positive(),
            updated: date,
            created: date.optional(),
            folder: z.string().max(512).optional(),
            tags: z.array(z.string().max(80)).max(50).optional(),
            deleted: date.optional(),
            preset: z.boolean(),
            asset: z.boolean().optional(),
            design: z.unknown(),
        }),
    ),
    history: z.array(z.strictObject({ id, project: id, date, name: z.string().max(120), design: z.unknown() })),
    profiles: z.array(
        z.strictObject({
            name: z.string().min(1).max(80),
            dx: z.number(),
            dy: z.number(),
            scale: z.number().min(80).max(120),
        }),
    ),
    preferences: z.record(z.string(), z.string().max(10000)),
});
const zipLimit = 512000000,
    expandedLimit = 750000000;
export class ArchiveError extends Error {}
export async function backup(progress: (s: string) => void = () => {}, selection?: string[]) {
    const started = Date.now();
    progress('Packing library');
    const db = await database();
    try {
        const tx = db.transaction(['projects', 'assets', 'history', 'profiles', 'preferences', 'jobs'], 'readwrite');
        const projects = (await tx.objectStore('projects').getAll()).filter(
            (p) => !selection || selection.includes(p.id),
        );
        if (selection && projects.length !== selection.length) throw new ArchiveError('Invalid records');
        const history = selection ? [] : await tx.objectStore('history').getAll();
        const jobs = selection ? [] : await tx.objectStore('jobs').getAll();
        const profiles = selection ? [] : await tx.objectStore('profiles').getAll();
        const assets = new Map<string, string>();
        for (const id of imageRefs([...projects, ...history])) {
            const file = await tx.objectStore('assets').get(id);
            if (!file) throw new ArchiveError('Missing image');
            assets.set(id, file.src);
        }
        const preferences: Record<string, string> = {};
        for (const key of selection ? [] : settings) {
            const value = preference(key);
            if (value) {
                preferences[key] = value;
                await tx.objectStore('preferences').put(value, key);
            }
        }
        await tx.done;
        const files: Unzipped = {};
        for (const { design } of [...projects, ...history])
            for (const e of design.elements)
                if (e.type === 'image') {
                    const ref = String(e.asset),
                        src = assets.get(ref) ?? ref;
                    const key = ref.startsWith('asset:') ? ref : await assetId(src);
                    files['assets/' + key.slice(6)] = strToU8(src);
                    e.asset = key;
                }
        files['library.json'] = strToU8(
            JSON.stringify({
                version:
                    jobs.length || projects.some((p) => p.created || p.folder || p.tags || p.design.version === 3)
                        ? 2
                        : 1,
                jobs: jobs.length ? jobs : undefined,
                projects,
                history,
                profiles,
                preferences,
            }),
        );
        if (Object.values(files).reduce((n, f) => n + f.length, 0) > expandedLimit)
            throw new ArchiveError('Archive too large');
        progress('Checking archive');
        try {
            await inspect(files);
        } catch {
            throw new ArchiveError('Invalid records');
        }
        const bytes = await new Promise<Uint8Array>((resolve, reject) =>
            zip(files, { level: 3 }, (err, data) => (err ? reject(err) : resolve(data))),
        );
        if (bytes.length > zipLimit) throw new ArchiveError('Archive too large');
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([Uint8Array.from(bytes)], { type: 'application/zip' }));
        link.download = selection ? 'Selection.sticker.zip' : 'Sticker-Gen.sticker.zip';
        link.click();
        if (!selection) {
            remember('lastBackup', String(started));
            if (Number(preference('lastChange')) <= started) remember('dirtySince', '');
        }
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } finally {
        db.close();
    }
}
export async function validateBackup(file: File) {
    if (file.size > zipLimit) throw new ArchiveError('Archive too large');
    let bytes = 0,
        invalid = false;
    const entries = new Set<string>();
    const input = new Uint8Array(await file.arrayBuffer());
    const files = await new Promise<Unzipped>((resolve, reject) =>
        unzip(
            input,
            {
                filter: (f) => {
                    if (entries.has(f.name)) invalid = true;
                    entries.add(f.name);
                    bytes += f.originalSize;
                    if (
                        bytes > expandedLimit ||
                        !(
                            f.name === 'library.json' ||
                            (/^assets\/[a-f0-9]{64}$/.test(f.name) && f.originalSize < 2800000)
                        )
                    )
                        invalid = true;
                    return !invalid;
                },
            },
            (err, data) => (err ? reject(err) : resolve(data)),
        ),
    );
    if (bytes > expandedLimit) throw new ArchiveError('Archive too large');
    if (invalid || !files['library.json']) throw new ArchiveError('Invalid records');
    try {
        return await inspect(files);
    } catch {
        throw new ArchiveError('Invalid records');
    }
}
async function inspect(files: Unzipped) {
    const manifest = header.parse(JSON.parse(strFromU8(files['library.json'])));
    const ids = new Map(manifest.projects.map((p) => [p.id, crypto.randomUUID()]));
    if (ids.size !== manifest.projects.length || manifest.history.some((r) => !ids.has(r.project))) throw Error();
    const counts = new Map<string, number>();
    for (const r of manifest.history) {
        const key = r.project + (r.name ? 'named' : 'auto');
        const n = (counts.get(key) ?? 0) + 1;
        if (n > (r.name ? 10 : 20)) throw Error();
        counts.set(key, n);
    }
    const assets = new Map<string, { src: string; thumb: string }>();
    for (const [path, data] of Object.entries(files)) {
        if (path === 'library.json') continue;
        const src = strFromU8(data),
            ref = await assetId(src);
        if (ref.slice(6) !== path.slice(7) || !/^data:image\/(png|jpeg|webp);base64,/.test(src)) throw Error();
        await checkImage(src);
        assets.set(ref, { src, thumb: await smallImage(src) });
    }
    function design(value: unknown) {
        const d = value as Design;
        const refs = new Map<string, string>();
        const elements = d.elements.map((e) => {
            if (e.type !== 'image') return e;
            const file = assets.get(String(e.asset));
            if (!file) throw Error();
            refs.set(e.id, String(e.asset));
            return { ...e, asset: file.src };
        });
        const result = documentSchema.parse({ ...d, elements });
        return {
            ...result,
            version: result.version === 3 ? (3 as const) : (2 as const),
            elements: result.elements.map((e) => (e.type === 'image' ? { ...e, asset: refs.get(e.id)! } : e)),
        };
    }
    const projects: Project[] = manifest.projects.map((p) => ({ ...p, id: ids.get(p.id)!, design: design(p.design) }));
    const history = manifest.history.map((r) => ({
        ...r,
        id: crypto.randomUUID(),
        project: ids.get(r.project)!,
        design: design(r.design),
    }));
    return {
        jobs: manifest.jobs.length,
        projects: projects.length,
        history: history.length,
        profiles: manifest.profiles.length,
        assets: assets.size,
        async restore() {
            const db = await database();
            try {
                const tx = db.transaction(
                    ['projects', 'history', 'assets', 'thumbs', 'profiles', 'preferences', 'jobs'],
                    'readwrite',
                );
                try {
                    for (const [id, a] of assets) {
                        await tx.objectStore('assets').put({ id, src: a.src });
                        await tx.objectStore('thumbs').put({ id, src: a.thumb });
                    }
                    for (const p of projects) await tx.objectStore('projects').add(p);
                    for (const h of history) await tx.objectStore('history').add(h);
                    const names = new Map<string, string>();
                    const store = tx.objectStore('profiles');
                    for (const p of manifest.profiles) {
                        let name = p.name,
                            n = 2;
                        while (await store.getKey(name)) name = p.name.slice(0, 70) + ' ' + n++;
                        await store.add({ ...p, name });
                        names.set(p.name, name);
                    }
                    const jobs = tx.objectStore('jobs');
                    for (const job of manifest.jobs) {
                        let name = job.name,
                            n = 2;
                        while (await jobs.getKey(name)) name = job.name.slice(0, 70) + ' ' + n++;
                        await jobs.add({ ...job, name, profile: names.get(job.profile) ?? job.profile });
                    }
                    const prefs = settings.filter((k) => manifest.preferences[k] && !preference(k));
                    for (const k of prefs) await tx.objectStore('preferences').put(manifest.preferences[k], k);
                    await tx.done;
                    changed();
                    for (const k of prefs) remember(k, manifest.preferences[k]);
                } catch (err) {
                    try {
                        tx.abort();
                    } catch {
                        /* Already aborted */
                    }
                    await tx.done.catch(() => {});
                    throw err;
                }
            } finally {
                db.close();
            }
        },
    };
}

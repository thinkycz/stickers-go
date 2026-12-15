import { Head, Link, usePage, router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { Gallery, NewDesign, openProject } from '../sticker/Gallery';
import { Editor } from '../sticker/Editor';
import { project, loadDesign, list, save, type Project } from '../sticker/library';
import { MissingImage, failure } from '../sticker/records';
import { type Design } from '../sticker/model';
import { locale, preference, remember, t } from '../sticker/language';
import '../../css/studio.css';

let temporary: { project: Project; reason: string } | undefined;
export default function Studio() {
    const url = usePage().url;
    const path = url.split('?')[0];
    const id = path.split('/')[2];
    const [update, offer] = useState<ServiceWorker>();
    useEffect(() => {
        function available(e: Event) {
            offer((e as CustomEvent<ServiceWorker>).detail);
        }
        function failed() {
            setWarning('Offline cache unavailable');
        }
        function blocked() {
            setWarning('Close other Sticker Gen tabs and reload to upgrade storage');
        }
        window.addEventListener('storage-blocked', blocked);
        window.addEventListener('sticker-update', available);
        window.addEventListener('sticker-offline-failed', failed);
        void navigator.serviceWorker
            ?.getRegistration()
            .then((r) => {
                if (r?.waiting) offer(r.waiting);
            })
            .catch(() => {});
        return () => {
            window.removeEventListener('storage-blocked', blocked);
            window.removeEventListener('sticker-update', available);
            window.removeEventListener('sticker-offline-failed', failed);
        };
    }, []);
    const [dark, setDark] = useState(false),
        [projects, setProjects] = useState<Project[]>(),
        [warning, setWarning] = useState('');
    useEffect(() => {
        document.documentElement.lang = locale;
        setDark(
            preference('theme') ? preference('theme') === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches,
        );
        void list()
            .then(async (data) => {
                const active = data.find((p) => p.id === id && !p.deleted);
                if (active) active.design = await loadDesign(active.design);
                if (active && temporary?.project.id === active.id) temporary = undefined;
                setProjects(data);
                if (path === '/studio') {
                    const last = data.find((p) => !p.preset && !p.deleted && !p.asset && !p.design.template);
                    if (last) router.visit('/studio/' + last.id, { replace: true });
                }
            })
            .catch((err) => {
                setProjects([]);
                setWarning(
                    err instanceof MissingImage
                        ? 'Missing image. Restore a backup as a copy.'
                        : 'Storage unavailable. Reopen this browser and retry. Keep existing site data.',
                );
            });
    }, [path]);
    function toggle() {
        remember('theme', dark ? 'light' : 'dark');
        setDark(!dark);
    }
    async function create(d: Design) {
        const p = project(d);
        try {
            await save(p);
            temporary = undefined;
        } catch (err) {
            temporary = { project: p, reason: failure(err) };
        }
        openProject(p.id);
    }
    async function change(p: Project, remove = false) {
        try {
            await save(p, remove);
            setProjects(await list());
            return true;
        } catch {
            if (!path.startsWith('/studio')) setWarning('Save failed. Reload to see the latest projects.');
            return false;
        }
    }
    const current =
        temporary && temporary.project.id === id
            ? temporary.project
            : projects?.find((p) => p.id === id && !p.preset && !p.deleted && !p.asset);
    return (
        <div className={'sg' + (dark ? ' dark' : '')}>
            <Head title="Sticker Gen" />
            {update && (
                <div className="strip update">
                    {t('Update available')}
                    {current ? (
                        <Link href="/">{t('Projects')}</Link>
                    ) : (
                        <button
                            onClick={() => {
                                navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
                                    once: true,
                                });
                                update.postMessage('update');
                            }}
                        >
                            {t('Update')}
                        </button>
                    )}
                </div>
            )}
            {warning && !current && <div role="alert">{t(warning)}</div>}
            {!projects ? (
                <main className="gallery">Sticker Gen …</main>
            ) : path.startsWith('/studio') ? (
                current ? (
                    <Editor
                        key={current.id}
                        initial={current}
                        initialError={temporary && temporary.project.id === id ? temporary.reason : undefined}
                        dark={dark}
                        toggle={toggle}
                        create={(d) => void create(d)}
                        presets={projects.filter((p) => p.preset && !p.deleted)}
                        savePreset={change}
                    />
                ) : !id ? (
                    <NewDesign
                        close={() => router.visit('/')}
                        create={(d) => void create(d)}
                        presets={projects.filter((p) => p.preset && !p.deleted)}
                    />
                ) : (
                    <main className="gallery">
                        {t('Project unavailable in this browser')} <Link href="/">{t('Projects')}</Link>
                    </main>
                )
            ) : (
                <Gallery
                    refresh={async () => setProjects(await list())}
                    path={path}
                    projects={projects}
                    create={(d) => void create(d)}
                    change={(p, r) => void change(p, r)}
                    dark={dark}
                    toggle={toggle}
                />
            )}
        </div>
    );
}

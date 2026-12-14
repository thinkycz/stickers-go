import { useState } from 'react';
import { Star } from 'lucide-react';
import { type Design, clone } from './model';
import { samples, categories, collectionTemplates } from './templates';
import { Artwork } from './Artwork';
import { Button, Choice, Modal } from './ui';
import { preference, remember, t } from './language';
import { Tile } from './Gallery';
import { type Project, loadDesign } from './library';
const templates = [
    ...collectionTemplates(),
    ...samples().map((d, i) => ({ category: categories[[0, 1, 1, 3, 2, 5][i]], d })),
];
export function TemplateShelf({ projects, create }: { projects: Project[]; create: (d: Design) => void }) {
    const [category, choose] = useState(''),
        [query, search] = useState(''),
        [favs, favorite] = useState(preference('templates')?.split('|') ?? []),
        [star, filter] = useState(false),
        [preview, show] = useState<Design>();
    const all = [
        ...projects.filter((p) => p.design.template).map((p) => ({ category: 'Personal', d: p.design })),
        ...templates,
    ];
    return (
        <>
            <div className="row search">
                <input placeholder={t('Search')} value={query} onChange={(ev) => search(ev.target.value)} />
                <Choice
                    title="Category"
                    value={category}
                    options={{ '': 'All', ...Object.fromEntries([...categories, 'Personal'].map((k) => [k, k])) }}
                    set={choose}
                />
                <Button icon={Star} small label="Favourites" active={star} run={() => filter(!star)} />
            </div>
            <p>{t('Food labels are examples. Check ingredients and allergens before printing.')}</p>
            <div className="cards">
                {all
                    .filter(
                        (o) =>
                            (!category || o.category === category) &&
                            (!star || favs.includes(o.d.name)) &&
                            (o.d.name + ' ' + t(o.category)).toLowerCase().includes(query.toLowerCase()),
                    )
                    .map(({ category: c, d }, i) => (
                        <section key={i}>
                            <Tile d={d} open={() => void loadDesign(d).then(show)} />
                            <div className="row actions">
                                <small>{t(c)}</small>
                                <Button
                                    small
                                    icon={Star}
                                    label="Favourite"
                                    active={favs.includes(d.name)}
                                    run={() => {
                                        const next = favs.includes(d.name)
                                            ? favs.filter((x) => x !== d.name)
                                            : [...favs, d.name];
                                        favorite(next);
                                        remember('templates', next.join('|'));
                                    }}
                                />
                            </div>
                        </section>
                    ))}
            </div>
            {preview && (
                <Modal title={preview.name} close={() => show(undefined)}>
                    <div className="largePreview" style={{ aspectRatio: preview.sheet.sw / preview.sheet.sh }}>
                        <Artwork d={preview} />
                    </div>
                    <button className="primary" onClick={() => create({ ...clone(preview), template: false })}>
                        {t('Use template')}
                    </button>
                </Modal>
            )}
        </>
    );
}

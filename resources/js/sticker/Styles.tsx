import { useState } from 'react';
import { Choice, NumberBox } from './ui';
import { type Item, type Unit } from './model';
import { imageData } from './library';
import { t, remember, preference } from './language';

export function Styles({ e, set, unit }: { e: Item; set: (p: Partial<Item>) => void; unit: Unit }) {
    const [recent, colors] = useState(
        () =>
            preference('colors')
                ?.split(',')
                .filter((s) => /^#[0-9a-f]{6}$/i.test(s))
                .slice(0, 8) ?? [],
    );
    const options: Record<string, string> = {
        ...(e.type === 'text' ? { color: 'Color' } : 'fill' in e ? { fill: 'Fill', stroke: 'Stroke' } : {}),
        back: 'Background',
        border: 'Border',
    };
    const [field, choose] = useState(Object.keys(options)[0]);
    const picker = (window as Window & { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } })
        .EyeDropper;
    function paint(hex: string) {
        set({ [field]: hex, ...(field === 'border' && !e.borderWidth ? { borderWidth: 250 } : {}) });
        const next = [hex, ...recent.filter((k) => k !== hex)].slice(0, 8);
        colors(next);
        remember('colors', next.join(','));
    }
    return (
        <>
            {e.type === 'text' && (
                <>
                    <NumberBox
                        title="Letter spacing"
                        min={-10}
                        max={50}
                        value={e.tracking ?? 0}
                        set={(tracking) => set({ tracking })}
                    />
                    <Choice
                        title="Decoration"
                        value={e.decoration ?? 'none'}
                        options={{ none: 'None', underline: 'Underline', 'line-through': 'Strike' }}
                        set={(v) => set({ decoration: v as typeof e.decoration })}
                    />
                    <label>
                        <input type="checkbox" checked={!!e.wrap} onChange={() => set({ wrap: !e.wrap })} />
                        {t('Wrap text')}
                    </label>
                </>
            )}
            {e.type === 'image' && (
                <>
                    <label>
                        {t('Replace image')}
                        <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={(ev) => {
                                const f = ev.target.files?.[0];
                                if (f)
                                    void imageData(f)
                                        .then((asset) => set({ asset }))
                                        .catch(() => alert(t('Use PNG, JPEG or WebP up to 2 MiB and 4096 px.')));
                            }}
                        />
                    </label>
                    <NumberBox title="Crop zoom" value={e.crop ?? 1} min={1} max={10} set={(crop) => set({ crop })} />
                    {(e.crop ?? 1) > 1 && (
                        <div className="pair">
                            {(['focusX', 'focusY'] as const).map((k, i) => (
                                <NumberBox
                                    key={k}
                                    title={i ? 'Crop Y %' : 'Crop X %'}
                                    value={Math.round((e[k] ?? 0.5) * 100)}
                                    min={0}
                                    max={100}
                                    set={(n) => set({ [k]: n / 100 })}
                                />
                            ))}
                        </div>
                    )}
                </>
            )}
            <div className="pair">
                <NumberBox
                    title="Corners"
                    value={e.corner ?? 0}
                    unit={unit}
                    min={0}
                    set={(corner) => set({ corner })}
                />
                <NumberBox
                    title="Border"
                    value={e.borderWidth ?? 0}
                    unit={unit}
                    min={0}
                    set={(borderWidth) => set({ borderWidth, border: e.border ?? '#18392a' })}
                />
                {e.type !== 'image' && (
                    <NumberBox title="Opacity" min={0} max={1} value={e.alpha ?? 1} set={(alpha) => set({ alpha })} />
                )}
                <label>
                    <input type="checkbox" checked={!!e.shadow} onChange={() => set({ shadow: !e.shadow })} />
                    {t('Shadow')}
                </label>
            </div>
            <Choice title="Swatches" options={options} set={choose} value={field} />
            <div className="wrap palette">
                {[
                    ...new Set([
                        '#103e35',
                        '#ed672b',
                        '#ffe99b',
                        '#badecd',
                        '#473262',
                        '#202124',
                        '#ffffff',
                        ...recent,
                    ]),
                ].map((hex) => (
                    <button
                        type="button"
                        key={hex}
                        style={{ background: hex }}
                        aria-label={hex}
                        onClick={() => paint(hex)}
                    />
                ))}
                <input aria-label={t('Custom')} type="color" onChange={(ev) => paint(ev.target.value)} />
                {picker && (
                    <button
                        onClick={() =>
                            void new picker()
                                .open()
                                .then((r) => paint(r.sRGBHex))
                                .catch(() => {})
                        }
                    >
                        {t('Eyedropper')}
                    </button>
                )}
                {field === 'back' && <button onClick={() => set({ back: undefined })}>{t('None')}</button>}
            </div>
        </>
    );
}

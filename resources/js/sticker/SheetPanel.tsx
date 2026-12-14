import { Stock } from './Stock';
import { useState } from 'react';
import { fit, free, display, maximum, valid, papers, blank, type Sheet } from './model';
import { NumberBox, Choice } from './ui';
import { t } from './language';
import { project, type Project } from './library';
export function SheetPanel({
    s,
    change,
    savePreset,
}: {
    s: Sheet;
    change: (s: Sheet, turn?: boolean) => void;
    savePreset: (p: Project) => Promise<boolean>;
}) {
    const [catalog, open] = useState('');
    const [notice, notify] = useState('');
    const [draft, set] = useState({ source: s, value: s });
    const sheet = draft.source === s ? draft.value : s;
    function update(patch: Partial<Sheet>, auto = false) {
        notify('');
        const next = { ...sheet, ...patch };
        fit(next);
        if (auto) maximum(next);
        set({ source: s, value: next });
        if (valid(next)) change(next);
    }
    return (
        <>
            <h3>{t('Sheet settings')}</h3>
            <div className="wrap">
                <button className="active" onClick={() => open('catalog')}>
                    {t('A4 catalog')}
                </button>
                <button onClick={() => open('optimize')}>{t('Optimize plain paper')}</button>
            </div>
            {catalog && <Stock sheet={s} optimize={catalog === 'optimize'} apply={change} close={() => open('')} />}
            <div className="pair">
                <Choice
                    title="Paper"
                    options={{ custom: 'Custom', ...Object.fromEntries(Object.keys(papers).map((k) => [k, k])) }}
                    value={
                        Object.keys(papers).find((k) => papers[k][0] === sheet.w && papers[k][1] === sheet.h) ??
                        'custom'
                    }
                    set={(key) => {
                        if (key === 'custom') {
                            document.querySelector<HTMLInputElement>('aside input[type=number]')?.select();
                            return;
                        }
                        if (papers[key]) update({ w: papers[key][0], h: papers[key][1] }, sheet.mode === 'fixed');
                    }}
                />
                <Choice
                    title="Units"
                    options={{ mm: 'mm', in: 'in' }}
                    value={sheet.unit}
                    set={(unit) => update({ unit: unit as Sheet['unit'] })}
                />
            </div>
            <div className="pair">
                {(['w', 'h'] as const).map((k, i) => (
                    <NumberBox
                        key={k}
                        title={i ? 'Paper height' : 'Paper width'}
                        value={sheet[k]}
                        unit={sheet.unit}
                        set={(v) => update({ [k]: v })}
                    />
                ))}
            </div>
            <Choice
                title="Shape"
                value={sheet.shape}
                options={{ rect: 'Rectangle', round: 'Rounded', circle: 'Circle' }}
                set={(shape) => update({ shape: shape as Sheet['shape'] }, sheet.mode === 'fixed')}
            />
            <Choice
                title="Layout"
                value={sheet.mode}
                options={{ fixed: 'Fixed size', auto: 'Fit grid' }}
                set={(mode) => update({ mode: mode as Sheet['mode'] })}
            />
            <div className="pair">
                {(['sw', 'sh', 'cols', 'rows', 'left', 'right', 'top', 'bottom', 'gx', 'gy'] as const).map((k, i) => (
                    <NumberBox
                        key={k}
                        title={
                            ['Width', 'Height', 'Columns', 'Rows', 'Left', 'Right', 'Top', 'Bottom', 'Gap X', 'Gap Y'][
                                i
                            ]
                        }
                        disabled={i < 2 && (sheet.mode === 'auto' || (i === 1 && sheet.shape === 'circle'))}
                        value={sheet[k]}
                        integer
                        unit={i === 2 || i === 3 ? undefined : sheet.unit}
                        set={(v) => update({ [k]: v })}
                    />
                ))}
            </div>
            <button onClick={() => update({ mode: 'fixed' }, true)}>{t('Fit maximum labels')}</button>
            {!valid(sheet) ? (
                <p role="alert">{t('Invalid layout. Preview shows the last valid sheet.')}</p>
            ) : (
                <>
                    <p>
                        {sheet.cols * sheet.rows} {t('labels')} · {t('Unused')}{' '}
                        {free(sheet)
                            .map((n) => display(n, sheet.unit))
                            .join(' × ')}{' '}
                        {sheet.unit}
                    </p>
                    <button
                        className="active"
                        onClick={() => {
                            const name = prompt(t('Save preset'))?.trim().slice(0, 120);
                            if (name)
                                void savePreset(project({ ...blank(name), sheet }, true)).then((ok) =>
                                    notify(ok ? 'Preset saved' : 'Preset could not be saved'),
                                );
                        }}
                    >
                        {t('Save preset')}
                    </button>
                    {notice && <p role="status">{t(notice)}</p>}
                </>
            )}
        </>
    );
}

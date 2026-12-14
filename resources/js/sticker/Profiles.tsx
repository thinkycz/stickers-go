import { useState } from 'react';
import { Choice, NumberBox } from './ui';
import { t } from './language';
import { profiles, storeProfile } from './records';
export type Profile = { name: string; dx: number; dy: number; scale: number };
export const neutral: Profile = { name: '', dx: 0, dy: 0, scale: 100 };
export function Profiles({ value, set }: { value: Profile; set: (v: Profile) => void }) {
    const [list, refresh] = useState<Profile[]>([]);
    const [error, fail] = useState(false);
    async function save(remove = false) {
        const name = remove ? value.name : prompt(t('Printer profile'), value.name)?.trim().slice(0, 80);
        if (!name) return;
        try {
            await storeProfile({ ...value, name }, remove);
            refresh(await profiles());
            set(remove ? neutral : { ...value, name });
            fail(false);
        } catch {
            fail(true);
        }
    }
    return (
        <details
            onToggle={(ev) => {
                if (ev.currentTarget.open)
                    void profiles()
                        .then(refresh)
                        .catch(() => fail(true));
            }}
        >
            <summary>
                {t('Printer profile')} · {value.name || value.scale + '%'}
            </summary>
            <Choice
                title="Printer profile"
                options={{ '': '—', ...Object.fromEntries(list.map((p) => [p.name, p.name])) }}
                value={value.name}
                set={(name) => set(list.find((p) => p.name === name) ?? neutral)}
            />
            <NumberBox
                title="Scale %"
                value={value.scale}
                min={80}
                max={120}
                set={(scale) => set({ ...value, scale })}
            />
            <div className="wrap">
                <button onClick={() => void save()}>{t('Save')}</button>
                <button onClick={() => set(neutral)}>{t('Reset')}</button>
                {value.name && <button onClick={() => void save(true)}>{t('Delete')}</button>}
            </div>
            {error && <p role="alert">{t('Save failed')}</p>}
        </details>
    );
}

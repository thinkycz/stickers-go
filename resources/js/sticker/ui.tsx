import { useEffect, useRef, type ReactNode } from 'react';
import { Moon, Sun, Sticker, X, Languages, type LucideIcon } from 'lucide-react';
import { Link } from '@inertiajs/react';
import { display, physical, type Unit } from './model';
import { locale, t, remember } from './language';

export function Button({
    icon: Icon,
    label,
    active,
    disabled,
    small,
    run,
    primary,
}: {
    icon: LucideIcon;
    label: string;
    active?: boolean;
    disabled?: boolean;
    small?: boolean;
    run: () => void;
    primary?: boolean;
}) {
    return (
        <button
            type="button"
            aria-pressed={active}
            className={primary ? 'primary' : active ? 'active' : ''}
            onClick={run}
            disabled={disabled}
            title={t(label)}
            aria-label={t(label)}
        >
            <Icon />
            {!small && <span>{t(label)}</span>}
        </button>
    );
}
export function Brand() {
    return (
        <Link className="brand" href="/" title={t('Projects')}>
            <i>
                <Sticker />
            </i>
            <b>Sticker Gen</b>
        </Link>
    );
}
export function Theme({ dark, toggle }: { dark: boolean; toggle: () => void }) {
    return (
        <>
            <label className="language" title={t('Language')}>
                <Languages />
                <select
                    aria-label={t('Language')}
                    value={locale}
                    onChange={(e) => {
                        remember('lang', e.target.value);
                        location.reload();
                    }}
                >
                    <option value="en">English</option>
                    <option value="cs">Čeština</option>
                    <option value="vi">Tiếng Việt</option>
                </select>
            </label>
            <Button icon={dark ? Sun : Moon} small label={dark ? 'Light mode' : 'Dark mode'} run={toggle} />
        </>
    );
}
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        dialog.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
        return () => dialog.close();
    }, []);
    return (
        <dialog
            ref={ref}
            aria-label={t(title)}
            onCancel={close}
            onClick={(e) => {
                if (e.target === e.currentTarget) close();
            }}
        >
            <section>
                <div className="row">
                    <h2>{t(title)}</h2>
                    <Button small icon={X} label="Close" run={close} />
                </div>
                {children}
            </section>
        </dialog>
    );
}
export function NumberBox({
    title,
    value,
    set,
    unit,
    min = -2000000,
    max = 2000000,
    integer = false,
    disabled = false,
}: {
    title: string;
    value: number;
    set: (v: number) => void;
    unit?: Unit;
    min?: number;
    max?: number;
    integer?: boolean;
    disabled?: boolean;
}) {
    const shown = unit ? display(value, unit) : value;
    return (
        <label>
            {t(title)}
            <input
                key={shown}
                aria-label={t(title)}
                disabled={disabled}
                type="number"
                step="any"
                defaultValue={shown}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                }}
                onBlur={(e) => {
                    const input = e.currentTarget;
                    const n = unit ? physical(input.valueAsNumber, unit) : input.valueAsNumber;
                    if (Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n)) && n !== value)
                        set(n);
                    else input.value = String(shown);
                }}
            />
        </label>
    );
}
export function Choice({
    title,
    value,
    options,
    set,
}: {
    title: string;
    value: string;
    options: Record<string, string>;
    set: (s: string) => void;
}) {
    return (
        <label>
            {t(title)}
            <select aria-label={t(title)} value={value} onChange={(e) => set(e.target.value)}>
                {Object.entries(options).map(([v, name]) => (
                    <option key={v} value={v}>
                        {t(name)}
                    </option>
                ))}
            </select>
        </label>
    );
}

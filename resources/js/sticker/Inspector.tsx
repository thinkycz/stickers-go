import { bounds } from './geometry';
import { Styles } from './Styles';
import { useState } from 'react';
import {
    Lock,
    Unlock,
    Eye,
    EyeOff,
    ChevronUp,
    ChevronDown,
    Copy,
    Trash2,
    AlignCenterHorizontal,
    AlignCenterVertical,
    AlignHorizontalDistributeCenter,
    AlignVerticalDistributeCenter,
} from 'lucide-react';
import { type Item, type Design } from './model';
import { Choice, NumberBox, Button } from './ui';
import { t } from './language';

export function itemName(e: Item) {
    return 'value' in e
        ? e.value || t('Empty')
        : e.motif
          ? t(e.motif)
          : t({ image: 'Image', line: 'Line', ellipse: 'Ellipse', box: 'Rectangle' }[e.type]);
}
type Props = {
    d: Design;
    ids: string[];
    select: (ids: string[]) => void;
    commit: (d: Design) => void;
    duplicate: () => void;
    remove: () => void;
    fields: string[];
};
export function Inspector({ d, ids, select, commit, duplicate, remove, fields }: Props) {
    const elements = d.elements,
        s = d.sheet,
        selected = elements.filter((e) => ids.includes(e.id)),
        e = selected.at(-1);
    const [relative, reference] = useState('selection');
    const text = selected.find((x) => x.type === 'text');
    function shared(change: (x: Item) => Item) {
        commit({ ...d, elements: elements.map((x) => (!x.locked && ids.includes(x.id) ? change(x) : x)) });
    }
    function patch(id: string, changes: Partial<Item>) {
        commit({ ...d, elements: elements.map((x) => (x.id === id ? ({ ...x, ...changes } as Item) : x)) });
    }
    function update(changes: Partial<Item>) {
        if (e) patch(e.id, changes);
    }
    function reorder(i: number, by: number) {
        const next = elements.slice();
        next.splice(i + by, 0, ...next.splice(i, 1));
        commit({ ...d, elements: next });
    }
    function arrange(axis: 'x' | 'y', spread = false, edge = 0.5) {
        const dim = axis === 'x' ? 'w' : 'h';
        const groups = new Map<string, Item[]>();
        for (const x of selected) {
            const key = x.group ?? x.id;
            groups.set(key, [...(groups.get(key) ?? []), x]);
        }
        const units = [...groups.values()]
            .map((layers) => ({ layers, box: bounds(layers) }))
            .sort((a, b) => a.box[axis] - b.box[axis]);
        const area = units.length === 1 || relative === 'label' ? { x: 0, y: 0, w: s.sw, h: s.sh } : bounds(selected);
        if (spread && units.length < 2) return;
        const gap = spread ? (area[dim] - units.reduce((sum, o) => sum + o.box[dim], 0)) / (units.length - 1) : 0;
        let cursor = area[axis];
        const shifts = new Map<string, number>();
        for (const { box, layers } of units) {
            const next = spread ? cursor : area[axis] + edge * (area[dim] - box[dim]);
            if (!layers.some((x) => x.locked))
                for (const layer of layers) shifts.set(layer.id, Math.round(next - box[axis]));
            cursor += box[dim] + gap;
        }
        commit({
            ...d,
            elements: elements.map((x) => (shifts.has(x.id) ? { ...x, [axis]: x[axis] + shifts.get(x.id)! } : x)),
        });
    }
    return (
        <>
            {e && (
                <>
                    <div className="row">
                        <h3>
                            {t('Selection')} · {selected.length}
                        </h3>
                        <Button small label="Duplicate" icon={Copy} run={duplicate} />
                        <Button small label="Delete" icon={Trash2} run={remove} />
                    </div>
                    <div className="row">
                        <Button
                            small
                            label="Center horizontally"
                            icon={AlignCenterHorizontal}
                            run={() => arrange('x')}
                        />
                        <Button small label="Center vertically" icon={AlignCenterVertical} run={() => arrange('y')} />
                        {selected.filter((x) => !x.locked).length > 2 && (
                            <>
                                <Button
                                    small
                                    label="Distribute horizontally"
                                    icon={AlignHorizontalDistributeCenter}
                                    run={() => arrange('x', true)}
                                />
                                <Button
                                    small
                                    label="Distribute vertically"
                                    icon={AlignVerticalDistributeCenter}
                                    run={() => arrange('y', true)}
                                />
                            </>
                        )}
                    </div>
                    <div className="wrap edges">
                        {['Left', 'Right', 'Top', 'Bottom'].map((label, i) => (
                            <button key={label} onClick={() => arrange(i < 2 ? 'x' : 'y', false, i % 2)}>
                                {t(label)}
                            </button>
                        ))}
                    </div>
                    {selected.length > 1 && (
                        <Choice
                            title="Align to"
                            value={relative}
                            set={reference}
                            options={{ label: 'Label', selection: 'Selection' }}
                        />
                    )}
                    <div className="wrap">
                        {(['Left', 'Right', 'Top', 'Bottom'] as const).map((label, i) => (
                            <button key={label} onClick={() => arrange(i < 2 ? 'x' : 'y', false, i % 2)}>
                                {t(label)}
                            </button>
                        ))}
                    </div>
                    {selected.length > 1 && (
                        <fieldset disabled={selected.every((x) => x.locked)}>
                            <NumberBox
                                title="Opacity"
                                min={0}
                                max={1}
                                value={e.alpha ?? 1}
                                set={(alpha) => shared((x) => ({ ...x, alpha }))}
                            />
                            <label>
                                {t('Color')}
                                <input
                                    type="color"
                                    onChange={(ev) =>
                                        shared((x) =>
                                            x.type === 'text'
                                                ? { ...x, color: ev.target.value }
                                                : 'fill' in x
                                                  ? { ...x, fill: ev.target.value }
                                                  : x,
                                        )
                                    }
                                />
                            </label>
                            {text && (
                                <>
                                    <NumberBox
                                        title="Size (pt)"
                                        value={text.size}
                                        min={1}
                                        max={1000}
                                        set={(size) => shared((x) => (x.type === 'text' ? { ...x, size } : x))}
                                    />
                                    <Choice
                                        title="Font"
                                        value={text.font}
                                        options={Object.fromEntries(
                                            [
                                                'Inter',
                                                'Oswald',
                                                'Playfair Display',
                                                'Dancing Script',
                                                'Hanken Grotesk',
                                                'Geist Mono',
                                                'serif',
                                            ].map((v) => [v, v]),
                                        )}
                                        set={(font) => shared((x) => (x.type === 'text' ? { ...x, font } : x))}
                                    />
                                </>
                            )}
                        </fieldset>
                    )}
                    {selected.length === 1 && (
                        <fieldset disabled={e.locked}>
                            <div className="pair">
                                {(['x', 'y', 'w', 'h'] as const).map((k, i) => (
                                    <NumberBox
                                        key={k}
                                        title={['X', 'Y', 'Width', 'Height'][i]}
                                        unit={s.unit}
                                        value={e[k]}
                                        min={i < 2 ? -2000000 : 100}
                                        set={(v) => update({ [k]: v })}
                                    />
                                ))}
                                <NumberBox
                                    title="Rotation °"
                                    value={e.angle}
                                    min={-360}
                                    max={360}
                                    set={(angle) => update({ angle })}
                                />
                            </div>
                            {'value' in e && (
                                <>
                                    <label>
                                        {t('Content')}
                                        <textarea
                                            value={e.value}
                                            maxLength={e.type === 'text' ? 10000 : 1000}
                                            onChange={(ev) => update({ value: ev.target.value })}
                                        />
                                    </label>
                                    <div className="wrap">
                                        {[...fields, 'number', 'index', 'row', 'col'].map((k) => (
                                            <button
                                                className="token"
                                                disabled={
                                                    e.value.length + k.length + 2 > (e.type === 'text' ? 10000 : 1000)
                                                }
                                                key={k}
                                                onClick={() => update({ value: e.value + '{' + k + '}' })}
                                            >
                                                {'{' + k + '}'}
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}
                            {e.type === 'text' && (
                                <>
                                    <label>
                                        <input
                                            type="checkbox"
                                            checked={!!e.minSize}
                                            onChange={(ev) =>
                                                update({ minSize: ev.target.checked ? Math.min(e.size, 6) : undefined })
                                            }
                                        />
                                        {t('Shrink to fit')}
                                    </label>
                                    {e.minSize && (
                                        <NumberBox
                                            title="Minimum (pt)"
                                            min={Math.min(1, e.size)}
                                            max={e.size}
                                            value={Math.min(e.size, e.minSize)}
                                            set={(minSize) => update({ minSize })}
                                        />
                                    )}
                                    <Choice
                                        title="Font"
                                        value={e.font}
                                        options={{
                                            Inter: 'Inter',
                                            Oswald: 'Oswald',
                                            'Playfair Display': 'Playfair Display',
                                            'Dancing Script': 'Dancing Script',
                                            'Hanken Grotesk': 'Hanken Grotesk',
                                            'Geist Mono': 'Geist Mono',
                                            serif: 'Serif',
                                        }}
                                        set={(font) => update({ font })}
                                    />
                                    <div className="pair">
                                        <NumberBox
                                            title="Size (pt)"
                                            value={e.size}
                                            min={1}
                                            max={1000}
                                            set={(size) => update({ size })}
                                        />
                                        <Choice
                                            title="Weight"
                                            value={String(e.weight)}
                                            options={{ 400: '400', 600: '600', 700: '700', 800: '800' }}
                                            set={(v) => update({ weight: Number(v) })}
                                        />
                                        <NumberBox
                                            title="Line height"
                                            value={e.leading}
                                            min={0.1}
                                            max={10}
                                            set={(leading) => update({ leading })}
                                        />
                                        <Choice
                                            title="Align"
                                            options={{ start: 'Left', middle: 'Center', end: 'Right' }}
                                            value={e.align}
                                            set={(v) => update({ align: v as typeof e.align })}
                                        />
                                    </div>
                                    <label>
                                        {t('Color')}
                                        <input
                                            type="color"
                                            value={e.color}
                                            onChange={(ev) => update({ color: ev.target.value })}
                                        />
                                    </label>
                                </>
                            )}
                            {e.type === 'code' && (
                                <>
                                    <Choice
                                        title="Format"
                                        value={e.format}
                                        options={{
                                            code128: 'Code 128',
                                            ean13: 'EAN-13',
                                            ean8: 'EAN-8',
                                            upca: 'UPC-A',
                                            qrcode: 'QR',
                                        }}
                                        set={(v) => update({ format: v as typeof e.format })}
                                    />
                                    {e.format !== 'qrcode' && (
                                        <label>
                                            <input
                                                type="checkbox"
                                                checked={e.caption}
                                                onChange={() => update({ caption: !e.caption })}
                                            />
                                            {t('Caption')}
                                        </label>
                                    )}
                                </>
                            )}
                            {e.type === 'image' && (
                                <>
                                    <NumberBox
                                        title="Opacity"
                                        value={e.opacity}
                                        min={0}
                                        max={1}
                                        set={(opacity) => update({ opacity })}
                                    />
                                    <label>
                                        <input
                                            type="checkbox"
                                            checked={e.contain}
                                            onChange={() => update({ contain: !e.contain })}
                                        />
                                        {t('Keep proportions')}
                                    </label>
                                </>
                            )}
                            {'fill' in e && (
                                <>
                                    <div className="pair">
                                        {(['fill', 'stroke'] as const).map((k) => (
                                            <label key={k}>
                                                {t(k === 'fill' ? 'Fill' : 'Stroke')}
                                                <input
                                                    type="color"
                                                    value={e[k]}
                                                    onChange={(ev) => update({ [k]: ev.target.value })}
                                                />
                                            </label>
                                        ))}
                                    </div>
                                    <NumberBox
                                        title="Stroke width"
                                        unit={s.unit}
                                        value={e.width}
                                        min={0}
                                        set={(width) => update({ width })}
                                    />
                                    <label>
                                        <input
                                            type="checkbox"
                                            checked={e.outline}
                                            onChange={() => update({ outline: !e.outline })}
                                        />
                                        {t('Outline only')}
                                    </label>
                                </>
                            )}
                            <Styles key={e.id} e={e} unit={s.unit} set={update} />
                        </fieldset>
                    )}
                </>
            )}
            <h3>
                {t('Layers')} · {elements.length}
            </h3>
            {!elements.length && <p>{t('Add text, an image or a shape to begin.')}</p>}
            {elements
                .map((x, i) => (
                    <div
                        draggable
                        onDragStart={(ev) => ev.dataTransfer.setData('application/x-sticker-layer', String(i))}
                        onDragOver={(ev) => ev.preventDefault()}
                        onDrop={(ev) => {
                            ev.preventDefault();
                            const raw = ev.dataTransfer.getData('application/x-sticker-layer');
                            if (raw && elements[Number(raw)]) reorder(Number(raw), i - Number(raw));
                        }}
                        className={'row layer' + (ids.includes(x.id) ? ' active' : '')}
                        key={x.id}
                    >
                        <button
                            onClick={(ev) =>
                                select(
                                    ev.shiftKey
                                        ? ids.includes(x.id)
                                            ? ids.filter((id) => id !== x.id)
                                            : [...ids, x.id]
                                        : [x.id],
                                )
                            }
                        >
                            <span>{itemName(x)}</span>
                        </button>
                        <Button
                            small
                            icon={ChevronUp}
                            disabled={i === elements.length - 1}
                            label="Forward"
                            run={() => reorder(i, 1)}
                        />
                        <Button small icon={ChevronDown} disabled={!i} label="Backward" run={() => reorder(i, -1)} />
                        <Button
                            small
                            label={x.hidden ? 'Show' : 'Hide'}
                            icon={x.hidden ? EyeOff : Eye}
                            run={() => patch(x.id, { hidden: !x.hidden })}
                        />
                        <Button
                            small
                            label={x.locked ? 'Unlock' : 'Lock'}
                            icon={x.locked ? Lock : Unlock}
                            run={() => patch(x.id, { locked: !x.locked })}
                        />
                    </div>
                ))
                .reverse()}
        </>
    );
}

import { t } from './language';
import { z } from 'zod';
import { valid, type Design } from './model';

export interface Project {
    id: string;
    revision: number;
    updated: number;
    created?: number;
    folder?: string;
    tags?: string[];
    design: Design;
    preset: boolean;
    deleted?: number;
    asset?: boolean;
}
export { list, save, Conflict, loadDesign } from './records';
export function project(design: Design, preset = false): Project {
    return { id: crypto.randomUUID(), revision: 0, updated: Date.now(), design, preset };
}
export function download(d: Design) {
    try {
        d = checkedDesign(d);
    } catch (err) {
        alert(String(err));
        return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = d.name + '.sticker.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
}
const dim = z.int().min(100).max(2000000),
    pos = z.int().min(-2000000).max(2000000),
    color = z.string().regex(/^#[0-9a-f]{6}$/i);
const base = {
    id: z.string().regex(/^[\w-]{1,64}$/),
    x: pos,
    y: pos,
    w: dim,
    h: dim,
    angle: z.number().min(-360).max(360),
    locked: z.boolean(),
    group: z
        .string()
        .regex(/^[\w-]{1,64}$/)
        .optional(),
    alpha: z.number().min(0).max(1).optional(),
    shadow: z.boolean().optional(),
    corner: z.int().min(0).max(2000000).optional(),
    back: color.optional(),
    border: color.optional(),
    borderWidth: z.int().min(0).max(2000000).optional(),
    motif: z.string().max(40).optional(),
    hidden: z.boolean(),
};
function schema(mode: 'packed' | 'editing' | 'portable') {
    const element = z.discriminatedUnion('type', [
        z.strictObject({
            ...base,
            type: z.literal('text'),
            value: z.string().max(10000),
            tracking: z.number().min(-10).max(50).optional(),
            wrap: z.boolean().optional(),
            decoration: z.enum(['none', 'underline', 'line-through']).optional(),
            font: z.enum([
                'Oswald',
                'Playfair Display',
                'Dancing Script',
                'Inter',
                'Hanken Grotesk',
                'Geist Mono',
                'serif',
            ]),
            size: z.number().positive().max(1000),
            minSize: z.number().positive().max(1000).optional(),
            weight: z.int().min(100).max(900),
            leading: z.number().positive().max(10),
            color,
            align: z.enum(['start', 'middle', 'end']),
        }),
        z.strictObject({
            ...base,
            type: z.literal('code'),
            format: z.enum(['code128', 'ean13', 'ean8', 'upca', 'qrcode']),
            value: z.string().max(1000),
            caption: z.boolean(),
        }),
        z.strictObject({
            ...base,
            type: z.enum(['line', 'box', 'ellipse']),
            fill: color,
            stroke: color,
            width: z.int().min(0).max(2000000),
            outline: z.boolean(),
        }),
        z.strictObject({
            ...base,
            type: z.literal('image'),
            asset:
                mode === 'editing'
                    ? z
                          .string()
                          .max(2796230)
                          .regex(/^data:image\/(png|jpeg|webp);base64,/)
                    : mode === 'packed'
                      ? z.string().regex(/^asset:[a-f0-9]{64}$/)
                      : z
                            .string()
                            .max(2796230)
                            .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/),
            opacity: z.number().min(0).max(1),
            contain: z.boolean(),
            crop: z.number().min(1).max(10).optional(),
            focusX: z.number().min(0).max(1).optional(),
            focusY: z.number().min(0).max(1).optional(),
        }),
    ]);
    return z.strictObject({
        version: z.union([z.literal(1), z.literal(2), z.literal(3)]),
        name: z.string().trim().min(1).max(120),
        favourite: z.boolean(),
        template: z.boolean(),
        start: z.int().min(0).max(999999999),
        step: z.int().positive().max(999999),
        sheet: z
            .strictObject({
                w: dim,
                h: dim,
                sw: dim,
                sh: dim,
                left: pos,
                right: pos,
                top: pos,
                bottom: pos,
                gx: pos,
                gy: pos,
                rows: z.int(),
                cols: z.int(),
                unit: z.enum(['in', 'mm']),
                shape: z.enum(['rect', 'round', 'circle']),
                mode: z.enum(['auto', 'fixed']),
            })
            .refine(valid),
        elements: z
            .array(element)
            .max(100)
            .refine((items) => new Set(items.map((e) => e.id)).size === items.length),
    });
}
export const documentSchema = schema('portable');
const schemas = { packed: schema('packed'), editing: schema('editing'), portable: documentSchema };
export function checkedDesign(d: Design, mode: keyof typeof schemas = 'portable') {
    const normalized: Design = {
        ...d,
        version: d.elements.some((e) => e.type === 'text' && e.minSize !== undefined) ? 3 : 2,
        name: d.name.trim() || t('Untitled'),
    };
    const result = schemas[mode].safeParse(normalized);
    if (!result.success) {
        const issue = result.error.issues[0];
        const [, index, field] = issue.path;
        throw Error(
            (typeof index === 'number'
                ? t('Layer') + ' ' + (index + 1) + ' · ' + String(field ?? '')
                : String(issue.path[0])) +
                ' · ' +
                t('Invalid value'),
        );
    }
    return normalized;
}
export async function checkImage(src: string) {
    const bytes = atob(src.split(',')[1]);
    if (
        bytes.length > 2097152 ||
        !(
            bytes.startsWith('\x89PNG') ||
            bytes.startsWith('\xff\xd8\xff') ||
            (bytes.startsWith('RIFF') && bytes.slice(8, 12) === 'WEBP')
        )
    )
        throw Error();
    const img = new Image();
    img.src = src;
    await img.decode();
    if (Math.max(img.naturalWidth, img.naturalHeight) > 4096) throw Error();
    return src;
}
export async function imageData(file: File) {
    if (file.size > 2097152 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw Error();
    const src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(Error()));
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
    return checkImage(src);
}
export async function importProject(file: File) {
    if (file.size > 285000000) throw Error();
    const d = documentSchema.parse(JSON.parse(await file.text()));
    for (const e of d.elements) if (e.type === 'image') await checkImage(e.asset);
    return d;
}

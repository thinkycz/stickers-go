import { blank, item, type Item, type Design } from './model';
export function samples() {
    const base = blank('Yuzu • 60 × 30 mm');
    const text = (d: Design, value: string, y: number, size: number, color: string, weight = 700): Item =>
        ({
            ...item('text', d.sheet),
            value,
            size,
            color,
            weight,
            x: d.sheet.shape === 'circle' ? 8000 : 0,
            w: d.sheet.shape === 'circle' ? d.sheet.sw - 16000 : d.sheet.sw,
            h: Math.round(size * 530),
            y: y - size * 20,
        }) as Item;
    const shape = (d: Design, fill: string): Item =>
        ({
            ...item(d.sheet.shape === 'circle' ? 'ellipse' : 'box', d.sheet),
            x: 0,
            y: 0,
            w: d.sheet.sw,
            h: d.sheet.sh,
            fill,
            width: 0,
            locked: true,
        }) as Item;
    base.elements = [
        shape(base, '#ffecaa'),
        {
            ...item('ellipse', base.sheet),
            x: 3800,
            y: 3900,
            w: 5500,
            h: 5500,
            fill: '#ed672b',
            width: 0,
        } as Item,
        text(base, 'YUZU', 3500, 31, '#143e33', 800),
        text(base, 'C I T R U S   •   2 5 0   m l', 20700, 7, '#143e33'),
    ];
    const tea = blank('Sencha • Ø 44 mm');
    Object.assign(tea.sheet, {
        shape: 'circle',
        sw: 44000,
        sh: 44000,
        cols: 3,
        rows: 5,
    });
    tea.elements = [
        shape(tea, '#104e46'),
        {
            ...item('ellipse', tea.sheet),
            x: 1900,
            y: 1900,
            w: 40200,
            h: 40200,
            outline: true,
            stroke: '#e6ce8c',
            width: 240,
        } as Item,
        text(tea, '茶', 8000, 15, '#e6ce8c'),
        text(tea, 'Sencha', 16200, 20, '#fff7dd'),
        text(tea, 'J A P A N   /   5 0 g', 27400, 6, '#e6ce8c'),
    ];
    const product = blank('No. 01 • 90 × 40 mm');
    Object.assign(product.sheet, {
        sw: 90000,
        sh: 40000,
        cols: 2,
        rows: 6,
        shape: 'round',
    });
    product.elements = [
        shape(product, '#f1e7fa'),
        text(product, 'Studio No. {number}', 3500, 21, '#453559'),
        {
            ...item('code', product.sheet),
            x: 24000,
            y: 16000,
            w: 42000,
            h: 19500,
            value: 'SKU-{number}',
        } as Item,
    ];
    const address = blank('Address');
    address.elements = [
        text(address, 'Hana Nováková', 3900, 12, '#253932'),
        text(address, 'Vinohradská 12', 11700, 10, '#253932', 400),
        text(address, '120 00 Praha 2', 18200, 10, '#253932', 400),
    ];
    const retail = blank('Retail');
    retail.elements = [
        shape(retail, '#ffe2d4'),
        text(retail, 'HOUSE BLEND', 4100, 10, '#6d3321'),
        text(retail, '€ 12.90', 11000, 24, '#6d3321', 800),
    ];
    const asset = blank('Inventory');
    asset.elements = [
        {
            ...item('code', asset.sheet),
            format: 'qrcode',
            value: 'ID-{number}',
            x: 2500,
            y: 4000,
            w: 22000,
            h: 22000,
        } as Item,
        ...[text(asset, 'ASSET', 6500, 9, '#354362'), text(asset, 'ID-{number}', 13000, 13, '#17243b')].map((e) => ({
            ...e,
            x: 24500,
            w: 33000,
        })),
    ];
    return [base, tea, product, address, retail, asset];
}

export const categories = [
    'Food & drink',
    'Packaging',
    'Retail',
    'Shipping',
    'Ingredients & dates',
    'Inventory',
    'Branding',
];
const collection = [
    ['Taro milk tea', 'TARO', 'Mléčný čaj · 500 ml', 'Cup'],
    ['Výběrová káva', 'Brazílie', 'Praženo v Brně · 250 g', 'Bean'],
    ['Citronáda', 'Citron & máta', 'Domácí limonáda · 330 ml', 'Sun'],
    ['Pekárna', 'Skořicový šnek', 'PEČENO DNES', 'Waves'],
    ['Matcha latte', 'MATCHA', 'ovesné mléko · 400 ml', 'Leaf'],
    ['Studená káva', 'COLD BREW', 'Ledová káva · 250 ml', 'Bean'],
    ['Maliny', 'Malinový čaj', 'Ovocná směs · 50 g', 'Flower'],
    ['Voda', 'Pramen', 'JEMNĚ PERLIVÁ · 0,5 L', 'Drop'],
    ['Svíčka', 'Les po dešti', 'Sójový vosk · 180 g', 'Spark'],
    ['Mýdlo', 'Levandule', 'RUČNÍ VÝROBA · 90 g', 'Flower'],
    ['Čaj', 'Earl Grey', 'ČERNÝ ČAJ · 100 g', 'Leaf'],
    ['Sérum', 'Rosa', 'Pleťové sérum · 30 ml', 'Drop'],
    ['Med', 'Květový med', 'VČELAŘSTVÍ · 450 g', 'Sun'],
    ['Keramika', 'Hlína', 'RUČNĚ TOČENO', 'Heart'],
    ['Akční cena', '49 Kč', 'MANGO TEA · 500 ml', 'Spark'],
    ['Sleva', '−20 %', 'LETNÍ VÝPRODEJ', 'Sun'],
    ['Novinka', 'Novinka', 'Z NAŠÍ DÍLNY', 'Flower'],
    ['Regál', '79,90 Kč', 'ČAJ SENCHA · 100 g', 'code128'],
    ['Cena za kus', '129 Kč', 'KERAMICKÝ HRNEK', 'code128'],
    ['Dárkový poukaz', '500 Kč', 'DÁRKOVÝ POUKAZ', 'Heart'],
    ['Doručení', 'Jana Veselá', 'Květinová 12\n110 00 Praha 1', 'Parcel'],
    ['Zpáteční adresa', 'Odesílatel', 'Ateliér Modrá\n602 00 Brno', 'Parcel'],
    ['Křehké', 'KŘEHKÉ', 'Zacházejte opatrně', 'Heart'],
    ['Osobní odběr', 'Objednávka {number}', 'OSOBNÍ ODBĚR', 'qrcode'],
    ['Expedice', 'Zásilka {number}', 'ČESKÁ REPUBLIKA', 'code128'],
    ['Složení', 'Sušenky', 'Složení: pšeničná mouka,\nmáslo, cukr, vejce.', 'Leaf'],
    ['Alergeny', 'Alergeny', 'Obsahuje MLÉKO\na SÓJU.', 'Drop'],
    ['Vyrobeno', 'Vyrobeno', '14. 12. 2026 · šarže {number}', 'Sun'],
    ['Spotřeba', 'Spotřebujte do', '16. 12. 2026', 'Waves'],
    ['Trvanlivost', 'Min. trvanlivost', 'Do konce 06 / 2027', 'Leaf'],
    ['Sklad', 'SKLAD A', 'Police 03 · box {number}', 'qrcode'],
    ['Majetek', 'INV-{number}', 'MAJETEK FIRMY', 'code128'],
    ['Produkt', 'SKU-{number}', 'ČERNÝ ČAJ', 'code128'],
    ['Kontrola', 'Kontrola', 'Evidence č. {number}', 'qrcode'],
    ['Děkujeme', 'Děkujeme', 'ZA VÁŠ NÁKUP', 'Heart'],
    ['Pečeť', 'S láskou', 'VYROBENO V ČESKU', 'Spark'],
];
const palettes = [
    'f2e4ff 4d275f 9b67d1',
    'fff4d9 43291c b86a36',
    'ffe383 274732 ed6527',
    'fff5eb 783910 eb9056',
    '153f35 f9fac9 b3e783',
    '223652 f5ecd5 eba156',
    'ffe3e0 761b42 d63759',
    'd7edff 163958 3685c3',
];
export function collectionTemplates() {
    return collection.map(([name, title, subtitle, icon], i) => {
        const category = categories[[8, 14, 20, 25, 30, 34, 36].findIndex((n) => i < n)];
        const d = blank(name);
        const [bg, ink, accent] = palettes[i % 8].split(' ').map((v) => '#' + v);
        const circle = [1, 6, 9, 13, 15, 34, 35].includes(i),
            shipping = category === categories[3] || category === categories[4];
        const wide = shipping || icon === 'code128' || icon === 'qrcode';
        const w = circle ? 50000 : wide ? 90000 : 60000,
            h = circle ? 50000 : wide ? 40000 : 32000;
        d.sheet = {
            ...d.sheet,
            sw: w,
            sh: h,
            cols: wide ? 2 : 3,
            rows: circle ? 5 : wide ? 6 : 7,
            shape: circle ? 'circle' : i % 3 === 0 ? 'round' : 'rect',
        };
        const s = d.sheet;
        function shape(
            type: 'box' | 'ellipse',
            x: number,
            y: number,
            width: number,
            height: number,
            fill: string,
            stroke = fill,
            line = 0,
        ) {
            return { ...item(type, s), x, y, w: width, h: height, fill, stroke, width: line } as Extract<
                Item,
                { fill: string }
            >;
        }
        const text = (
            value: string,
            x: number,
            y: number,
            width: number,
            size: number,
            font: string,
            color = ink,
            start = false,
        ): Item =>
            ({
                ...item('text', s),
                value,
                x,
                y,
                w: width,
                h: Math.round(size * (font === 'Oswald' ? 570 : 510) * value.split('\n').length),
                size,
                font,
                color,
                align: start ? 'start' : 'middle',
            }) as Item;
        const heading = ['Oswald', 'Playfair Display', 'Dancing Script', 'Inter'][i % 4];
        const nameSize = Math.min(23, Math.floor((wide ? 180 : 150) / Math.max(title.length, 6)));
        const add = (...items: Item[]) => d.elements.push(...items);
        const mark = (x: number, y: number, n: number) => ({
            ...shape('box', x, y, n, n, '#ffffff', accent, Math.round(n * 0.047)),
            motif: icon,
        });
        add({ ...shape(circle ? 'ellipse' : 'box', 0, 0, w, h, shipping ? '#ffffff' : bg), locked: true });
        const color = shipping ? '#233537' : ink;
        if (i === 0) {
            for (const [x, y, n] of [
                [2500, 3500, 3500],
                [6400, 7400, 1500],
                [4200, 17700, 2700],
                [50500, 22500, 4700],
                [53800, 4800, 2600],
                [47300, 10600, 1500],
            ]) {
                add({ ...shape('ellipse', x, y, n, n, accent), alpha: 0.48 });
            }
            add(
                mark(26300, 1800, 7400),
                text(title, 10000, 9000, 40000, 21, heading),
                text(subtitle, 7000, 22500, 46000, 8, 'Geist Mono'),
            );
        } else if (i === 14 || i === 19) {
            add(
                shape('box', 0, 0, 18000, h, ink),
                { ...mark(3100, 9900, 11800), stroke: bg },
                text(title, 19000, 4300, 40000, i === 14 ? 22 : 14, 'Oswald'),
                text(subtitle, 19000, 19300, 40000, 7, 'Inter'),
            );
        } else if (i === 4 || i === 10) {
            add(
                { ...shape('box', 2200, 2000, 55600, 28000, bg, accent, 210), outline: true, corner: 1700 } as Item,
                mark(26500, 2800, 6600),
                text(title, 5000, 9700, 50000, 18, 'Playfair Display'),
                text(subtitle, 6000, 21500, 48000, 7, 'Inter'),
            );
        } else if (i === 22) {
            add(
                {
                    ...shape('box', 2400, 2200, 85200, 35600, '#fffafa', '#b93629', 900),
                    outline: true,
                    corner: 2000,
                } as Item,
                { ...mark(6800, 11000, 18000), stroke: '#b93629' },
                text(title, 26000, 4700, 57000, 28, 'Oswald', '#b93629'),
                text(subtitle, 26000, 23900, 57000, 10, 'Inter', '#b93629'),
            );
        } else if (circle) {
            add(
                { ...shape('ellipse', 2000, 2000, 46000, 46000, bg, accent, 420), outline: true } as Item,
                mark(20500, 5000, 9000),
                text(title, 4000, 15200, 42000, Math.min(18, nameSize), heading),
                text(subtitle, 7000, 29000, 36000, 7, 'Inter'),
            );
        } else if (icon === 'code128') {
            add(
                shape('box', 0, 0, 3500, h, accent),
                text(title, 7000, 1400, 44000, 18, 'Oswald', color, true),
                text(subtitle, 48000, 4600, 39000, 8, 'Inter', color),
                shape('box', 6000, 14500, 78000, 22500, '#ffffff'),
                { ...item('code', s), x: 14000, y: 16000, w: 62000, h: 19500, value: 'CZ-{number}' } as Item,
            );
        } else if (icon === 'qrcode') {
            add(
                shape('box', 5000, 5000, 30000, 30000, '#ffffff'),
                {
                    ...item('code', s),
                    x: 8000,
                    y: 8000,
                    w: 24000,
                    h: 24000,
                    format: 'qrcode',
                    value: 'ID-{number}',
                } as Item,
                text(title, 37000, 9000, 50000, Math.min(15, nameSize), heading, color),
                text(subtitle, 37000, 21500, 50000, 8, 'Inter', color),
            );
        } else if (wide) {
            add(
                shape('box', 0, 0, 3000, h, accent),
                mark(67000, 11000, 17000),
                text(title, 8500, 5500, 56500, 16, 'Inter', color, true),
                text(subtitle, 8500, 17800, 56000, 10, 'Hanken Grotesk', color, true),
            );
        } else if (i % 2) {
            add(
                shape('box', 0, h - 2200, w, 2200, accent),
                mark(3700, 7900, 15500),
                text(title, 21000, 5400, 37000, Math.min(nameSize, 16), heading),
                text(subtitle, 21000, 17700, 37000, 6.6, 'Inter'),
            );
        } else {
            add(
                mark(26200, 1800, 7600),
                text(title, 3000, 9500, 54000, Math.min(20, nameSize), heading),
                text(subtitle, 3500, 22200, 53000, 7.5, 'Geist Mono'),
            );
        }
        return { category, d };
    });
}

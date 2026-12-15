import { test, expect } from 'vite-plus/test';
import { blank, item } from '../../resources/js/sticker/model';
import { checkedDesign, documentSchema } from '../../resources/js/sticker/library';
import { assetId } from '../../resources/js/sticker/records';
test('a whole group move outside portable limits is rejected with a layer number', () => {
    const d = blank('Group');
    d.elements = [item('text', d.sheet), item('box', d.sheet)];
    expect(documentSchema.parse(JSON.parse(JSON.stringify(checkedDesign(d))))).toEqual(d);
    d.elements[1].x = 2000001;
    expect(() => checkedDesign(d)).toThrow(/Layer 2.*x/);
});
test('unchanged images reuse their hash promise', () => {
    const src = 'data:image/png;base64,AABB';
    expect(assetId(src)).toBe(assetId(src));
});

import { type Design } from './model';
function snapshot(d: Design): Design {
    return { ...d, sheet: { ...d.sheet }, elements: d.elements.map((e) => ({ ...e })) };
}
export function history() {
    const past: Design[] = [],
        future: Design[] = [];
    return {
        get canUndo() {
            return past.length > 0;
        },
        get canRedo() {
            return future.length > 0;
        },
        push(before: Design) {
            past.push(snapshot(before));
            if (past.length > 60) past.shift();
            future.length = 0;
        },
        move(current: Design, redo = false) {
            const target = (redo ? future : past).pop();
            if (!target) return current;
            (redo ? past : future).push(snapshot(current));
            return target;
        },
    };
}

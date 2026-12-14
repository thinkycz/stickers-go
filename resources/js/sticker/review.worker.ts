import { review } from './preflight';
self.onmessage = (ev: MessageEvent<Parameters<typeof review>>) => postMessage(review(...ev.data));

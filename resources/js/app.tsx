import '../css/app.css';
import { createInertiaApp } from '@inertiajs/react';

void createInertiaApp({
    serverHead: true,
    progress: {
        color: '#126c59',
    },
});
if (
    import.meta.env.PROD &&
    typeof navigator !== 'undefined' &&
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator
) {
    const sw = navigator.serviceWorker;
    void sw
        .register('/sw.js')
        .then((registration) => {
            function ready() {
                if (!registration.waiting || !sw.controller) return;
                window.dispatchEvent(new CustomEvent('sticker-update', { detail: registration.waiting }));
            }
            registration.addEventListener('updatefound', () =>
                registration.installing?.addEventListener('statechange', ready),
            );
            ready();
        })
        .catch(() => window.dispatchEvent(new Event('sticker-offline-failed')));
}

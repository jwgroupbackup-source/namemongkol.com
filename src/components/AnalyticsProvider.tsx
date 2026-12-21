'use client';

import { useEffect } from 'react';
import { attachAutoCapture, trackEvent } from '@/lib/analytics';

/**
 * Mount once in root layout — attaches a global click listener
 * that auto-tracks any element with a `data-track` attribute.
 */
export function AnalyticsProvider({ trackLanding }: { trackLanding: boolean }) {
    // Product links can be opened as soon as the page hydrates, before idle work runs.
    useEffect(attachAutoCapture, []);

    useEffect(() => {
        if (!trackLanding) return;
        const referrer = document.referrer.toLowerCase();
        const params = new URLSearchParams(window.location.search);
        const isOrganic = /google\.|bing\.|yahoo\.|duckduckgo\./.test(referrer)
            || params.get('utm_medium') === 'organic';

        if (isOrganic) {
            void trackEvent('funnel.organic_landing', {
                metadata: { landingPath: window.location.pathname },
            });
        }
    }, [trackLanding]);

    return null;
}

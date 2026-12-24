'use client';

import { useEffect, useRef } from 'react';
import { attachAutoCapture, prepareAnalyticsIdentity, trackEvent } from '@/lib/analytics';

/**
 * Mount once in root layout — attaches a global click listener
 * that auto-tracks any element with a `data-track` attribute.
 */
export function AnalyticsProvider({ trackLanding }: { trackLanding: boolean }) {
    const landingChecked = useRef(false);
    // Product links can be opened as soon as the page hydrates, before idle work runs.
    useEffect(attachAutoCapture, []);

    useEffect(() => {
        if (trackLanding) prepareAnalyticsIdentity();
        // Queue article landings alongside the read, before the idle callback.
        // Keep the existing deferred initialization for all other pages.
        if (landingChecked.current || (!trackLanding && !window.location.pathname.startsWith('/articles/'))) return;
        landingChecked.current = true;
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

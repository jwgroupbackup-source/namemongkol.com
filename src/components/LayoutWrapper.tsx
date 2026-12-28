'use client';

import { usesWorkerCredits } from '@/lib/cloudflareAccess';
import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { MobileSecondaryNav } from './MobileSecondaryNav';
import { MobileHeader } from './MobileHeader';
import { BottomNav } from './BottomNav';
import { watchCreditIdentity } from './creditIdentity';
import type { User } from '@supabase/supabase-js';

const Sidebar = dynamic(() => import('./Sidebar').then((mod) => mod.Sidebar), {
    ssr: false,
});
const TopNav = dynamic(() => import('./TopNav').then((mod) => mod.TopNav), {
    ssr: false,
});

export const LayoutWrapper = ({ children }: { children: React.ReactNode }) => {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [isDesktop, setIsDesktop] = useState(false);
    const [user, setUser] = useState<User | null>(null);
    const [creditScope, setCreditScope] = useState(0);
    const pathname = usePathname();
    const isAdminPage = pathname.startsWith('/admin');

    useEffect(() => {
        const mediaQuery = window.matchMedia('(min-width: 1024px)');
        const updateDesktop = () => setIsDesktop(mediaQuery.matches);

        updateDesktop();
        mediaQuery.addEventListener('change', updateDesktop);
        return () => mediaQuery.removeEventListener('change', updateDesktop);
    }, []);

    useEffect(() => {
        let cancelled = false;
        let timeoutId: number | null = null;
        let unsubscribe: (() => void) | null = null;
        const preview = usesWorkerCredits();
        const observeMember = watchCreditIdentity(() => setCreditScope(version => version + 1));

        timeoutId = window.setTimeout(() => {
            void import('@/utils/supabase').then(async ({ supabase }) => {
                if (cancelled) return;

                if (!preview) {
                    const { data: { user: currentUser } } = await supabase.auth.getUser();
                    if (cancelled) return;
                    setUser(currentUser);
                }

                const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
                    if (cancelled) return;
                    if (preview) observeMember(session?.user ?? null);
                    setUser(session?.user ?? null);
                });
                unsubscribe = () => subscription.unsubscribe();
            });
        }, preview ? 0 : 1800);

        return () => {
            cancelled = true;
            if (timeoutId !== null) window.clearTimeout(timeoutId);
            if (unsubscribe) unsubscribe();
        };
    }, []);

    // Admin pages use their own layout (AdminSidebar) — skip the main site shell
    if (isAdminPage) {
        return <>{children}</>;
    }

    return (
        <div className="cosmic-app-shell flex min-h-screen overflow-x-hidden">
            <div className="site-grid-backdrop" aria-hidden="true" />
            {(isDesktop || isSidebarOpen || pathname !== '/') ? (
                <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
            ) : null}
            <div className="relative z-10 flex-1 min-w-0 lg:pl-[360px] transition-all duration-300 bg-transparent">
                <MobileHeader onMenuClick={() => setIsSidebarOpen(!isSidebarOpen)} user={user} />
                {isDesktop ? <TopNav /> : null}
                <MobileSecondaryNav />
                <div key={creditScope} className="site-theme-content min-h-screen">{children}</div>
            </div>
            <BottomNav />
        </div>
    );
};

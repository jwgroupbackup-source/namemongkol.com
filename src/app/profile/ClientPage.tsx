'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/utils/supabase';
import { User } from '@supabase/supabase-js';
import { User as UserIcon, ArrowLeft, Mail, Crown } from 'lucide-react';
import Link from 'next/link';
import { MemberAvatar } from '@/components/MemberAvatar';

type MemberTier = 'free' | 'pro' | 'vvip';

function normalizeTier(tier?: string | null): MemberTier {
    const normalized = (tier || '').toLowerCase();
    if (normalized === 'pro' || normalized === 'vvip') return normalized;
    return 'free';
}

interface UserProfileData {
    userId: string;
    tier?: string | null;
}

export default function ProfileClientPage() {
    const [user, setUser] = useState<User | null>(null);
    const [profile, setProfile] = useState<UserProfileData | null>(null);
    const router = useRouter();
    const userId = user?.id;

    useEffect(() => {
        let active = true;
        let authChanged = false;

        const updateUser = (currentUser: User | null) => {
            if (!active) return;
            setUser(currentUser);
            if (!currentUser) {
                setProfile(null);
                router.replace('/login');
            }
        };

        const getUser = async () => {
            const { data: { user: currentUser } } = await supabase.auth.getUser();
            if (!authChanged) updateUser(currentUser);
        };

        void getUser();
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            authChanged = true;
            updateUser(session?.user ?? null);
        });

        return () => {
            active = false;
            subscription.unsubscribe();
        };
    }, [router]);

    useEffect(() => {
        if (!userId) return;
        let active = true;

        const getProfile = async () => {
            const { data: profileData } = await supabase
                .from('user_profiles')
                .select('tier')
                .eq('id', userId)
                .maybeSingle();

            if (active) setProfile({ userId, tier: profileData?.tier ?? null });
        };

        void getProfile();
        return () => { active = false; };
    }, [userId]);

    if (!user || profile?.userId !== user.id) {
        return (
            <div className="min-h-screen bg-[#0f172a] flex items-center justify-center text-amber-500">
                <div className="animate-pulse flex flex-col items-center gap-4">
                    <UserIcon size={48} />
                    <span className="text-lg font-medium">Loading Profile...</span>
                </div>
            </div>
        );
    }

    const memberTier = normalizeTier(profile?.tier);
    const tierClassName = memberTier === 'vvip'
        ? 'bg-amber-500/10 text-amber-300 border border-amber-500/30'
        : memberTier === 'pro'
            ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/30'
            : 'bg-slate-700/50 text-slate-300 border border-slate-600/50';

    return (
        <div className="min-h-screen bg-[#0f172a] pb-28">
            {/* Header */}
            <header className="sticky top-0 z-10 backdrop-blur-xl bg-[#0f172a]/80 border-b border-white/5">
                <div className="max-w-2xl px-4 h-16 flex items-center gap-4">
                    <Link prefetch={false} href="/" className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-white/5 text-slate-400 hover:text-white transition-colors">
                        <ArrowLeft size={20} />
                    </Link>
                    <h1 className="text-lg font-bold text-white tracking-wide">ข้อมูลส่วนตัว</h1>
                </div>
            </header>

            <main className="w-full max-w-[1400px] px-4 py-8 pt-6 md:pt-32">
                <div className="max-w-2xl">
                    {/* User Info Card */}
                    <div className="bg-white/5 border border-white/10 rounded-3xl p-6 mb-8 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none" />

                        <div className="flex items-center gap-6 mb-8 relative z-10">
                            <MemberAvatar user={user} size={80} className="shadow-lg shadow-amber-500/20" />
                            <div className="min-w-0 flex-1">
                                <h2 className="text-2xl font-bold text-white mb-1 break-words">
                                    {user?.user_metadata?.name || 'สมาชิก'}
                                </h2>
                                <p className="text-slate-400 text-sm flex items-center gap-2">
                                    <Mail size={14} className="shrink-0" />
                                    <span className="break-all">{user?.email}</span>
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4">
                            <div className="bg-black/20 rounded-2xl p-4 border border-white/5">
                                <label className="text-[11px] uppercase tracking-wider text-slate-500 font-bold mb-1 block">Account ID</label>
                                <code className="text-xs text-slate-300 font-mono break-all">{user?.id}</code>
                            </div>
                            <div className="bg-black/20 rounded-2xl p-4 border border-white/5">
                                <label className="text-[11px] uppercase tracking-wider text-slate-500 font-bold mb-2 block">Member Tier</label>
                                <div className="flex items-center gap-2">
                                    {memberTier === 'vvip' && <Crown size={16} className="text-amber-400" />}
                                    <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${tierClassName}`}>
                                        {memberTier}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}

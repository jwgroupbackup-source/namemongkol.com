'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */

import React, { useState, useEffect, useCallback } from 'react';
import { Search, Check, X, Trash2, MessageCircle, Star } from 'lucide-react';
import { Review } from '@/types';

export default function AdminReviewsPage() {
    const [reviews, setReviews] = useState<Review[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [saving, setSaving] = useState(false);

    const fetchReviews = useCallback(async () => {
        const Swal = (await import('sweetalert2')).default;
        setLoading(true);
        try {
            const query = new URLSearchParams({
                page: page.toString(),
                limit: '20',
                search,
                status: statusFilter
            });

            const res = await fetch(`/api/admin/reviews?${query}`, { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error('Reviews unavailable');
            const pages = Math.max(1, data.totalPages);
            setReviews(data.reviews);
            setTotalPages(pages);
            if (page > pages) setPage(pages);
        } catch (error) {
            console.error('Error fetching reviews:', error);
            setReviews([]);
            Swal.fire('โหลดรีวิวไม่ได้', 'กรุณาตรวจสอบสิทธิ์แล้วลองอีกครั้ง', 'error');
        } finally {
            setLoading(false);
        }
    }, [page, search, statusFilter]);

    useEffect(() => {
        const timeout = setTimeout(() => {
            fetchReviews();
        }, 300);
        return () => clearTimeout(timeout);
    }, [fetchReviews]);

    const handleUpdateStatus = async (id: string, newStatus: string) => {
        if (saving) return;
        setSaving(true);
        const Swal = (await import('sweetalert2')).default;
        try {
            if (newStatus === 'approved' && process.env.NEXT_PUBLIC_CF_STAGING === '1') {
                const result = await Swal.fire({
                    title: 'อนุมัติรีวิวนี้หรือไม่',
                    text: 'ระบบจะบันทึกบนเว็บจริงและมอบเครดิตตามเงื่อนไข',
                    icon: 'warning',
                    showCancelButton: true,
                    confirmButtonText: 'ยืนยันอนุมัติ',
                    cancelButtonText: 'ยกเลิก',
                });
                if (!result.isConfirmed) return;
            }
            const res = await fetch('/api/admin/reviews', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, status: newStatus })
            });

            const data = await res.json();
            if (data.success) {
                await fetchReviews();
                const toast = Swal.mixin({
                    toast: true,
                    position: 'top-end',
                    showConfirmButton: false,
                    timer: 2000,
                    timerProgressBar: true
                });
                toast.fire({
                    icon: 'success',
                    title: `Updated status to ${newStatus}`
                });
            } else {
                throw new Error(data.error);
            }
        } catch (error: any) {
            Swal.fire('Error', error.message, 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        const Swal = (await import('sweetalert2')).default;
        const result = await Swal.fire({
            title: 'Are you sure?',
            text: "You won't be able to revert this!",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            confirmButtonText: 'Yes, delete it!',
            background: '#1e293b',
            color: '#fff'
        });

        if (result.isConfirmed) {
            try {
                const res = await fetch(`/api/admin/reviews?id=${id}`, {
                    method: 'DELETE',
                });
                const data = await res.json();
                if (data.success) {
                    if (reviews.length === 1 && page > 1) setPage(page - 1);
                    else await fetchReviews();
                    Swal.fire({
                        title: 'Deleted!',
                        text: 'Review has been deleted.',
                        icon: 'success',
                        background: '#1e293b',
                        color: '#fff'
                    });
                } else {
                    throw new Error(data.error);
                }
            } catch (error: any) {
                Swal.fire('Error', error.message, 'error');
            }
        }
    };

    return (
        <div className="p-4 md:p-8">
            <div className="max-w-6xl mx-auto space-y-6">
                <header className="flex flex-col md:flex-row justify-between items-center gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                            <MessageCircle className="text-amber-500" />
                            จัดการบทวิจารณ์ (Reviews)
                        </h1>
                        <p className="text-slate-400 text-sm">
                            {process.env.NEXT_PUBLIC_CF_STAGING === '1'
                                ? 'แสดงเฉพาะรีวิวที่บัญชีนี้มีสิทธิ์ดู การอนุมัติจะให้เครดิตจริงตามเงื่อนไข'
                                : 'อนุมัติและดูแลเนื้อหารีวิวจากผู้ใช้งาน'}
                        </p>
                    </div>

                    <div className="relative w-full md:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                        <input
                            type="text"
                            placeholder="ค้นหา (ชื่อ / เนื้อหา)..."
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-10 pr-4 py-2 text-slate-200 focus:outline-none focus:border-amber-500 transition-all"
                        />
                    </div>
                </header>

                {/* Filters */}
                <div className="flex gap-2 bg-slate-900/50 p-1 rounded-xl w-fit border border-slate-700/50">
                    {['all', 'pending', 'approved', 'rejected'].map((status) => (
                        <button
                            key={status}
                            onClick={() => { setStatusFilter(status); setPage(1); }}
                            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${statusFilter === status
                                ? 'bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30'
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                                } capitalize`}
                        >
                            {status === 'all' ? 'All' : status}
                        </button>
                    ))}
                </div>

                {/* Table */}
                <div className="bg-slate-900/50 border border-slate-700/50 rounded-2xl overflow-hidden shadow-xl backdrop-blur-sm">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm text-slate-400">
                            <thead className="bg-slate-800/50 text-slate-200 uppercase font-medium">
                                <tr>
                                    <th className="px-6 py-4">Author</th>
                                    <th className="px-6 py-4">Rating</th>
                                    <th className="px-6 py-4">Content</th>
                                    <th className="px-6 py-4 text-center">Status</th>
                                    <th className="px-6 py-4 text-center">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/50">
                                {loading ? (
                                    <tr>
                                        <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                                            Loading reviews...
                                        </td>
                                    </tr>
                                ) : reviews.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                                            No reviews found.
                                        </td>
                                    </tr>
                                ) : (
                                    reviews.map((review) => (
                                        <tr key={review.id} className="hover:bg-slate-800/30 transition-colors">
                                            <td className="px-6 py-4">
                                                <div className="flex flex-col">
                                                    <span className="text-white font-bold">{review.nickname}</span>
                                                    <span className="text-xs text-slate-500">{review.role || '-'}</span>
                                                    <span className="text-xs text-amber-500 mt-1">{review.category}</span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex text-amber-400">
                                                    {[...Array(5)].map((_, i) => (
                                                        <Star key={i} size={14} className={i < review.rating ? 'fill-current' : 'text-slate-700'} />
                                                    ))}
                                                </div>
                                                <div className="text-[10px] text-slate-500 mt-1">
                                                    {new Date(review.date || review.created_at || new Date().toISOString()).toLocaleDateString('th-TH', {
                                                        year: 'numeric',
                                                        month: 'long',
                                                        day: 'numeric'
                                                    })}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 max-w-xs">
                                                <p className="line-clamp-2 text-slate-300">&quot;{review.content}&quot;</p>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <span className={`px-2 py-1 rounded-full text-xs font-bold uppercase ${review.status === 'approved' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                                                    review.status === 'rejected' ? 'bg-red-500/10 text-red-400 border border-red-500/20' :
                                                        'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                                                    }`}>
                                                    {review.status || 'pending'}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <div className="flex items-center justify-center gap-2">
                                                    {review.status !== 'approved' && (
                                                        <button
                                                            onClick={() => handleUpdateStatus(review.id, 'approved')}
                                                            disabled={saving}
                                                            className="p-1.5 rounded-lg hover:bg-emerald-500/20 text-emerald-400 transition-colors"
                                                            title="Approve"
                                                        >
                                                            <Check size={18} />
                                                        </button>
                                                    )}
                                                    {review.status !== 'rejected' && (
                                                        <button
                                                            onClick={() => handleUpdateStatus(review.id, 'rejected')}
                                                            disabled={saving}
                                                            className="p-1.5 rounded-lg hover:bg-orange-500/20 text-orange-400 transition-colors"
                                                            title="Reject"
                                                        >
                                                            <X size={18} />
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => handleDelete(review.id)}
                                                        disabled={saving}
                                                        className="p-1.5 rounded-lg hover:bg-red-500/20 text-red-400 transition-colors"
                                                        title="Delete"
                                                    >
                                                        <Trash2 size={18} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    {totalPages > 1 && (
                        <nav aria-label="หน้ารีวิว" className="flex items-center justify-between gap-3 border-t border-slate-700 p-4 text-sm text-slate-200">
                            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-600 px-4 py-2 disabled:opacity-40">ก่อนหน้า</button>
                            <span>หน้า {page} จาก {totalPages}</span>
                            <button type="button" disabled={page >= totalPages || loading} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-600 px-4 py-2 disabled:opacity-40">ถัดไป</button>
                        </nav>
                    )}
                </div>
            </div>
        </div>
    );
}

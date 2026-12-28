// Single list shared by the Worker, auth redirects, nav and smoke checks.
// Every enabled admin API must independently check the authenticated role.
export const previewAdminPages = [
    '/admin', '/admin/names', '/admin/pet-names', '/admin/pricing',
    '/admin/users', '/admin/settings', '/admin/analytics',
    '/admin/articles', '/admin/wallpapers', '/admin/phone-meanings', '/admin/premium-names',
];
export const previewAdminApis = [
    '/api/admin/stats', '/api/admin/names', '/api/admin/pet-names',
    '/api/admin/users', '/api/admin/preview-settings', '/api/admin/analytics',
    '/api/admin/preview-content', '/api/admin/article-images', '/api/admin/premium-names',
];
export const previewReadQueries = [
    '/api/nicknames/query', '/api/pet-names/query', '/api/public/check-nirun',
];
export const previewCreditPosts = [
    '/api/credits/debit', '/api/compare-names/compare', '/api/compare-names/reports',
    '/api/nicknames/unlock', '/api/pet-names/unlock', '/api/wallpapers/download',
    '/api/analyze-aura', '/api/analyze-palm', '/api/analyze-phone-ai',
];
export function previewAdminRead(path: string) {
    return previewAdminPages.includes(path.replace(/\.rsc$/, '')) || previewAdminApis.includes(path);
}
export function previewReportRead(path: string) {
    return /^\/api\/compare-names\/reports(?:\/[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})?$/i.test(path);
}

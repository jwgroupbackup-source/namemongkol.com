// Only the runtime binding used by the server route. Keep workerd's global
// browser types outside of the Next.js TypeScript project.
declare module 'cloudflare:workers' {
    export const env: { readonly NM_PREMIUM_SUPABASE_SECRET?: string };
}

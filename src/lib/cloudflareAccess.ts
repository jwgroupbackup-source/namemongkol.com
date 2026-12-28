// These reports are backed by RPCs granted exclusively to service_role.
// Keep the menu and server guard in agreement, including RSC page requests.
export function restrictedAdminReport(pathname: string): boolean {
    return process.env.NEXT_PUBLIC_CF_STAGING === '1' &&
        /^\/(?:api\/)?admin\/(?:analysis-results|returning-members|page-traffic|search-console)(?:[/.]|$)/i.test(pathname);
}

// Cloudflare purchases use the confirmed account, price and balance even
// when the rest of the site runs with all the normal navigation enabled.
export function usesWorkerCredits(): boolean {
    return process.env.NEXT_PUBLIC_CF_WORKER === '1' || process.env.NEXT_PUBLIC_CF_PREVIEW === '1';
}

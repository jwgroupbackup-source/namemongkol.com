/** Limit the preview browser client to session maintenance and reading the member header. */
export function previewAuthFetch(project: string): typeof fetch {
    const origin = new URL(project).origin;
    return async (input, init) => {
        const request = new Request(input, init);
        const { origin: target, pathname, searchParams } = new URL(request.url);
        const read = request.method === 'GET' && ['/auth/v1/user', '/rest/v1/user_profiles'].includes(pathname);
        const refresh = pathname === '/auth/v1/token' && searchParams.get('grant_type') === 'refresh_token';
        const logout = pathname === '/auth/v1/logout' && searchParams.get('scope') === 'local';
        if (target !== origin || !(read || (request.method === 'POST' && (refresh || logout)))) {
            return Response.json({ message: 'ยังไม่เปิดให้ทำรายการบนเว็บทดลอง' }, { status: 403 });
        }
        return fetch(request, { cache: 'no-store', redirect: 'error' });
    };
}

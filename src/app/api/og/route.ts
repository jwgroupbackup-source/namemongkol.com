import { socialImageResponse } from '@/lib/socialImageResponse';

// Backwards-compatible endpoint for custom images and existing shared URLs.
export function GET(request: Request) {
    return socialImageResponse(new URL(request.url).searchParams);
}

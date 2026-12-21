// The legacy URL exposes the same public snapshot. Keep a literal route
// lifetime here so Next can statically analyze both entry points.
export const revalidate = 300;
export { GET } from '../../live-stats/route';

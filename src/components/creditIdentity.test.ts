import { expect, it, vi } from 'vitest';
import { watchCreditIdentity } from './creditIdentity';

it('retains the first screen, sign-in and same-account refreshes, clearing unlocks on actual identity changes', () => {
    const reset = vi.fn();
    const observe = watchCreditIdentity(reset);
    observe(null);
    observe({ id: 'guest', is_anonymous: true });
    observe({ id: 'first' });
    observe({ id: 'first' });
    expect(reset).not.toHaveBeenCalled();
    observe({ id: 'second' });
    expect(reset).toHaveBeenCalledTimes(1);
    observe(null);
    observe(null);
    observe({ id: 'third' });
    expect(reset).toHaveBeenCalledTimes(2);
    observe({ id: 'third', is_anonymous: true });
    expect(reset).toHaveBeenCalledTimes(3);
});

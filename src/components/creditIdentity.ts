// Preserve the initial screen and token refreshes. Once a member has been
// identified, dropping or replacing that identity must clear local unlocks.
export function watchCreditIdentity(reset: () => void) {
    let memberId: string | undefined;
    return (user: { id: string; is_anonymous?: boolean } | null) => {
        const next = user && !user.is_anonymous ? user.id : undefined;
        if (memberId && memberId !== next) reset();
        memberId = next;
    };
}

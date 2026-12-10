/** Every paid attempt needs its own confirmation; no debit before a usable file. */
export async function runWallpaperDownload<T>(options: {
    premium: boolean;
    confirm: () => Promise<boolean>;
    prepare: () => Promise<T>;
    debit: () => Promise<void>;
    deliver: (file: T) => void;
}): Promise<boolean> {
    if (options.premium && !await options.confirm()) return false;
    const file = await options.prepare();
    if (options.premium) await options.debit();
    options.deliver(file);
    return true;
}

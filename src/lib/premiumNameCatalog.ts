import { premiumSearchNameDetails, premiumSearchNamesRaw } from '@/data/premiumSearchNames';
import premiumTransferredNames from '@/data/premiumTransferredNames.json';
import {
    mergePremiumNameSources,
    type PremiumNameData,
    type PremiumNameDetailInput,
} from '@/utils/premiumDataParser';

export function buildPremiumNameCatalog(
    remoteDetails: PremiumNameDetailInput[] = [],
): PremiumNameData[] {
    const remoteNamesRaw = remoteDetails.map((detail) => detail.name).join('\n');
    return mergePremiumNameSources(
        remoteNamesRaw,
        premiumSearchNameDetails,
        remoteDetails,
    );
}

const transferredNameKeys = new Set(premiumTransferredNames);

// Keep transferred memberships out of the static API-failure fallback too.
export const fallbackPremiumNameCatalog = mergePremiumNameSources(
    premiumSearchNamesRaw,
    premiumSearchNameDetails,
).filter(item => !transferredNameKeys.has(item.name));

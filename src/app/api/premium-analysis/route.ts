import { recoverPremiumAnalysis, runPremiumAnalysis } from '@/lib/premiumAnalysisServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = runPremiumAnalysis;
export const GET = recoverPremiumAnalysis;

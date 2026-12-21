// Match declared crawlers and preview clients, not humans opening links in
// social in-app browsers (FBAN/Instagram) or phones with "bot" in the model.
const automatedAgent = /\b(?:meta-webindexer|meta-externalagent|meta-externalfetcher|facebookexternalhit|facebot|googlebot|google-inspectiontool|googleother|adsbot-google|bingbot|applebot|duckduckbot|yandexbot|baiduspider|gptbot|oai-searchbot|chatgpt-user|claudebot|claude-searchbot|claude-user|perplexitybot|perplexity-user|ahrefsbot|semrushbot|petalbot|shapbot|twitterbot|linkedinbot|slackbot|discordbot|bot|crawler|spider|headlesschrome|chrome-lighthouse|lighthouse|prerender)\b/i;

export function isAutomatedAnalyticsAgent(userAgent: string | null | undefined): boolean {
    return !!userAgent && automatedAgent.test(userAgent);
}

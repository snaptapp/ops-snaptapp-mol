import { createFileRoute } from "@tanstack/react-router";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

/**
 * Public read-only Remote Config flags for More or Less clients (Flutter and Expo/Lovable).
 *
 * Intentionally excludes `allowedEmails` and internal ETag/metadata so test allowlists
 * never leak to unauthenticated callers. Cached for 60s at the edge.
 */
export const Route = createFileRoute("/api/public/remote-config")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS_HEADERS }),
      GET: async () => {
        const { getTopicSuggestionsConfig } = await import("@/lib/firebase/remote_config.server");
        const cfg = await getTopicSuggestionsConfig();

        const enableReviewPrompt =
          cfg.customParameters["enable_review_prompt"]?.value === "true";
        const rawMinGames = cfg.customParameters["review_prompt_min_games"]?.value;
        const reviewPromptMinGames = rawMinGames
          ? Math.max(1, Math.min(100, parseInt(rawMinGames, 10) || 5))
          : 5;

        return Response.json(
          {
            modes: cfg.modeVisibility,
            enableInterstitialAds: cfg.enableInterstitialAds,
            interstitialAdFrequencyRounds: cfg.interstitialAdFrequency,
            enableRewardedAds: cfg.enableRewardedAds,
            enableBannerAds: cfg.enableBannerAds,
            enableReviewPrompt,
            reviewPromptMinGames,
            customTopicSuggestions: cfg.defaultTopics,
          },
          {
            headers: {
              ...CORS_HEADERS,
              "Cache-Control": "public, max-age=60, s-maxage=60",
            },
          },
        );
      },
    },
  },
});

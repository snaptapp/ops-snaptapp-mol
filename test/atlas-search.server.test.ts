import { describe, expect, it, vi } from "vitest";
import {
  fetchAtlasDdmCalibration,
  resolveAtlasClaimSearchUrl,
  resolveAtlasRelayEndpoint,
  searchAtlasClaims,
} from "../src/lib/admin/atlas-search.server";

describe("atlas-search.server", () => {
  it("resolves sibling relay endpoints from ATLAS_RELAY_URL or ATLAS_LOOKUP_URL", () => {
    expect(resolveAtlasClaimSearchUrl({})).toBeNull();
    expect(resolveAtlasClaimSearchUrl({ ATLAS_RELAY_URL: "https://relay.example.com" })?.toString()).toBe(
      "https://relay.example.com/search-claims",
    );
    expect(resolveAtlasClaimSearchUrl({ ATLAS_LOOKUP_URL: "https://relay.example.com/lookup" })?.toString()).toBe(
      "https://relay.example.com/search-claims",
    );
    expect(
      resolveAtlasRelayEndpoint(
        { ATLAS_RELAY_URL: "https://relay.example.com/search-claims" },
        "/analytics/ddm-calibration",
      )?.toString(),
    ).toBe("https://relay.example.com/analytics/ddm-calibration");
    expect(resolveAtlasClaimSearchUrl({ ATLAS_RELAY_URL: "http://example.com" })).toBeNull();
    expect(resolveAtlasClaimSearchUrl({ ATLAS_RELAY_URL: "https://relay.example.com/unknown" })).toBeNull();
    expect(resolveAtlasClaimSearchUrl({ ATLAS_RELAY_URL: "http://127.0.0.1:8788" })?.toString()).toBe(
      "http://127.0.0.1:8788/search-claims",
    );
  });

  it("fails open when unconfigured or missing Access secrets", async () => {
    const fetchSpy = vi.fn();
    expect(await searchAtlasClaims({ query: "apollo" }, {}, fetchSpy)).toEqual({
      configured: false,
      query: "apollo",
      hits: [],
    });
    expect(
      await searchAtlasClaims({ query: "apollo" }, { ATLAS_RELAY_URL: "https://relay.example.com" }, fetchSpy),
    ).toEqual({
      configured: false,
      query: "apollo",
      hits: [],
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("forwards Access headers + X-Atlas-Admin-Key and filters valid hits", async () => {
    const fetchSpy = vi.fn<typeof fetch>(async (url, init) => {
      expect(String(url)).toBe("https://relay.example.com/search-claims");
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({ query: "deep ocean", limit: 5 });
      const headers = init?.headers as Record<string, string>;
      expect(headers["CF-Access-Client-Id"]).toBe("id-1");
      expect(headers["CF-Access-Client-Secret"]).toBe("sec-1");
      expect(headers["X-Atlas-Admin-Key"]).toBe("adm-1");
      return Response.json({
        query: "deep ocean",
        hits: [
          { fact_id: "f1", question: "Mariana Trench dive depth", specialty: "Deep Sea", score: 0.91 },
          { bad: true },
          { fact_id: "f2", question: "Malformed specialty", score: 0.5, specialty: { nested: true } },
        ],
      });
    });

    const res = await searchAtlasClaims(
      { query: "deep ocean", limit: 5 },
      {
        ATLAS_LOOKUP_URL: "https://relay.example.com/lookup",
        ATLAS_ACCESS_CLIENT_ID: "id-1",
        ATLAS_ACCESS_CLIENT_SECRET: "sec-1",
        ATLAS_ADMIN_SHARED_SECRET: "adm-1",
      },
      fetchSpy,
    );
    expect(res).toEqual({
      configured: true,
      query: "deep ocean",
      hits: [{ fact_id: "f1", question: "Mariana Trench dive depth", specialty: "Deep Sea", score: 0.91 }],
    });
  });

  it("degrades cleanly on non-200 responses and oversized payloads", async () => {
    const fetch503 = vi.fn<typeof fetch>(async () => new Response("nope", { status: 503 }));
    expect(
      await searchAtlasClaims({ query: "apollo" }, { ATLAS_RELAY_URL: "http://127.0.0.1:8788" }, fetch503),
    ).toEqual({
      configured: true,
      query: "apollo",
      hits: [],
      error: "atlas_search_unavailable",
    });

    const fetchHuge = vi.fn<typeof fetch>(
      async () => new Response(JSON.stringify({ hits: [], pad: "x".repeat(300_000) }), { status: 200 }),
    );
    expect(
      await searchAtlasClaims({ query: "apollo" }, { ATLAS_RELAY_URL: "http://127.0.0.1:8788" }, fetchHuge),
    ).toEqual({
      configured: true,
      query: "apollo",
      hits: [],
      error: "atlas_search_unavailable",
    });
  });

  it("fetches DDM calibration rollups, filters malformed rows, and degrades on errors", async () => {
    const skippedFetch = vi.fn<typeof fetch>();
    expect(await fetchAtlasDdmCalibration({ days: 30 }, {}, skippedFetch)).toEqual({
      configured: false,
      windowDays: 30,
      bySurprise: [],
      anomalies: [],
    });
    expect(skippedFetch).not.toHaveBeenCalled();

    const okFetch = vi.fn<typeof fetch>(async (url, init) => {
      expect(String(url)).toBe("https://relay.example.com/analytics/ddm-calibration");
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({ days: 7, minSamples: 10, anomalyLimit: 5 });
      const headers = init?.headers as Record<string, string>;
      expect(headers["CF-Access-Client-Id"]).toBe("id-1");
      expect(headers["CF-Access-Client-Secret"]).toBe("sec-1");
      expect(headers["X-Atlas-Admin-Key"]).toBe("adm-1");
      return Response.json({
        windowDays: 7,
        generatedAt: "2026-12-24T00:00:00.000Z",
        bySurprise: [
          { surprise_factor: 2, samples: 40, correctRate: 0.62, timeoutRate: 0.05, disputeRate: 0.01, avgLatencyMs: 3100 },
          { surprise_factor: 1, samples: 8, correctRate: 0.5, timeoutRate: 0, disputeRate: 0, avgLatencyMs: null },
          { surprise_factor: "bad" },
        ],
        anomalies: [
          { question_id: "f-bad", kind: "fact", category: "Space", surprise_factor: 3, samples: 12, correctRate: 0.16, timeoutRate: 0.08, disputeRate: 0.1, avgLatencyMs: 4900 },
          { question_id: "" },
        ],
      });
    });

    const res = await fetchAtlasDdmCalibration(
      { days: 7, minSamples: 10, anomalyLimit: 5 },
      {
        ATLAS_LOOKUP_URL: "https://relay.example.com/lookup",
        ATLAS_ACCESS_CLIENT_ID: "id-1",
        ATLAS_ACCESS_CLIENT_SECRET: "sec-1",
        ATLAS_ADMIN_SHARED_SECRET: "adm-1",
      },
      okFetch,
    );
    expect(res.configured).toBe(true);
    expect(res.windowDays).toBe(7);
    expect(res.bySurprise.length).toBe(2);
    expect(res.bySurprise[1]?.avgLatencyMs).toBeNull();
    expect(res.anomalies.length).toBe(1);
    expect(res.anomalies[0]?.question_id).toBe("f-bad");

    const failFetch = vi.fn<typeof fetch>(async () => {
      throw new Error("timeout");
    });
    expect(
      await fetchAtlasDdmCalibration({ days: 30 }, { ATLAS_RELAY_URL: "http://127.0.0.1:8788" }, failFetch),
    ).toEqual({
      configured: true,
      windowDays: 30,
      bySurprise: [],
      anomalies: [],
      error: "atlas_calibration_unavailable",
    });

    const driftedFetch = vi.fn<typeof fetch>(async () =>
      Response.json({ windowDays: 7, generatedAt: "2026-12-24T00:00:00.000Z" }),
    );
    expect(
      await fetchAtlasDdmCalibration({ days: 7 }, { ATLAS_RELAY_URL: "http://127.0.0.1:8788" }, driftedFetch),
    ).toEqual({
      configured: true,
      windowDays: 7,
      bySurprise: [],
      anomalies: [],
      error: "atlas_calibration_unavailable",
    });
  });
});

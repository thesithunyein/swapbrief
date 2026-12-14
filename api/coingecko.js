"use strict";

const { isSolanaAddress } = require("../lib/validation");
const { requestQuery, sendJson } = require("../lib/http");

const COINGECKO_BASE_URL = "https://pro-api.coingecko.com/api/v3";

module.exports = async function coingecko(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { error: "Use GET to request token context." });
  }

  const { address } = requestQuery(req);
  if (!isSolanaAddress(address)) {
    return sendJson(res, 400, { error: "Enter a valid Solana token mint address." });
  }

  const apiKey = process.env.COINGECKO_API_KEY;
  if (!apiKey) {
    return sendJson(res, 503, {
      error: "CoinGecko token lookup is paused right now. Swap estimates and transaction review still work."
    });
  }

  const encodedAddress = encodeURIComponent(address);
  const headers = { "x-cg-pro-api-key": apiKey, Accept: "application/json" };
  const urls = [
    `${COINGECKO_BASE_URL}/onchain/networks/solana/tokens/${encodedAddress}?include=top_pools`,
    `${COINGECKO_BASE_URL}/onchain/networks/solana/tokens/${encodedAddress}/info`
  ];

  try {
    const responses = await Promise.all(urls.map((url) => fetch(url, {
      headers,
      signal: AbortSignal.timeout(9000)
    })));

    if (responses.some((response) => response.status === 404)) {
      return sendJson(res, 404, { error: "CoinGecko has no token context for this mint." });
    }
    if (responses.some((response) => response.status === 429)) {
      return sendJson(res, 429, { error: "CoinGecko rate limit reached. Wait briefly, then retry." });
    }
    if (responses.some((response) => !response.ok)) {
      return sendJson(res, 502, { error: "CoinGecko could not return complete token context. Retry shortly." });
    }

    const [market, info] = await Promise.all(responses.map((response) => response.json()));
    const attributes = market?.data?.attributes;
    const infoAttributes = info?.data?.attributes;
    if (!attributes || !infoAttributes) {
      return sendJson(res, 502, { error: "CoinGecko returned an incomplete token response." });
    }

    const topPoolId = market?.data?.relationships?.top_pools?.data?.[0]?.id;
    const pool = Array.isArray(market?.included)
      ? market.included.find((item) => item.type === "pool" && item.id === topPoolId)?.attributes
        ?? market.included.find((item) => item.type === "pool")?.attributes
      : undefined;

    return sendJson(res, 200, {
      source: "CoinGecko",
      fetchedAt: new Date().toISOString(),
      token: {
        address: attributes.address,
        name: attributes.name ?? infoAttributes.name ?? null,
        symbol: attributes.symbol ?? infoAttributes.symbol ?? null,
        decimals: attributes.decimals ?? null,
        priceUsd: attributes.price_usd ?? null,
        marketCapUsd: attributes.market_cap_usd ?? null,
        fdvUsd: attributes.fdv_usd ?? null,
        totalReserveUsd: attributes.total_reserve_in_usd ?? null,
        volume24hUsd: attributes.volume_usd?.h24 ?? null,
        lastTradeTimestamp: attributes.last_trade_timestamp ?? null,
        gtVerified: infoAttributes.gt_verified ?? null,
        gtScore: infoAttributes.gt_score ?? null,
        isNsfw: infoAttributes.is_nsfw ?? null,
        mintAuthority: infoAttributes.mint_authority ?? null,
        freezeAuthority: infoAttributes.freeze_authority ?? null
      },
      topPool: pool ? {
        address: pool.address ?? null,
        name: pool.name ?? null,
        reserveUsd: pool.reserve_in_usd ?? null,
        volume24hUsd: pool.volume_usd?.h24 ?? null,
        priceChange24hPercent: pool.price_change_percentage?.h24 ?? null,
        createdAt: pool.pool_created_at ?? null
      } : null,
      notice: "CoinGecko data is market context, not a transaction simulation or safety guarantee."
    });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    return sendJson(res, timedOut ? 504 : 502, {
      error: timedOut
        ? "CoinGecko took too long to respond. Retry the request."
        : "CoinGecko is temporarily unavailable. Retry the request."
    });
  }
};

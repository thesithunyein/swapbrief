"use strict";

const { isBaseUnits, isSolanaAddress } = require("../lib/validation");
const { requestQuery, sendJson } = require("../lib/http");

module.exports = async function order(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { error: "Use GET to request a Jupiter order." });
  }

  const { inputMint, outputMint, amount, taker } = requestQuery(req);
  if (!isSolanaAddress(inputMint) || !isSolanaAddress(outputMint) || inputMint === outputMint) {
    return sendJson(res, 400, { error: "Choose two different valid Solana token mints." });
  }
  if (!isBaseUnits(amount)) {
    return sendJson(res, 400, { error: "Enter a positive amount within the supported token range." });
  }
  if (taker && !isSolanaAddress(taker)) {
    return sendJson(res, 400, { error: "Connect a valid Solana wallet before requesting an executable order." });
  }

  const params = new URLSearchParams({
    inputMint,
    outputMint,
    amount,
    maxSupportedTransactionVersion: "0"
  });
  if (taker) params.set("taker", taker);
  const headers = { Accept: "application/json" };
  if (process.env.JUPITER_API_KEY) {
    headers["x-api-key"] = process.env.JUPITER_API_KEY;
  }

  try {
    const response = await fetch(`https://api.jup.ag/swap/v2/order?${params}`, {
      headers,
      signal: AbortSignal.timeout(10000)
    });
    const order = await response.json().catch(() => null);
    if (!response.ok) {
      const message = response.status === 401 || response.status === 403
        ? "Jupiter rejected the request. Check JUPITER_API_KEY in Vercel Environment Variables."
        : response.status === 429
          ? "Jupiter rate limit reached. Wait briefly, then request a new quote."
          : "Jupiter could not create an order. Review the token and amount, then retry.";
      return sendJson(res, response.status === 429 ? 429 : 502, { error: message });
    }
    if (!order || typeof order.requestId !== "string") {
      return sendJson(res, 502, { error: "Jupiter returned an incomplete order response." });
    }

    return sendJson(res, 200, {
      requestId: order.requestId,
      transaction: typeof order.transaction === "string" ? order.transaction : null,
      transactionVersion: order.transactionVersion ?? null,
      inputMint: order.inputMint ?? inputMint,
      outputMint: order.outputMint ?? outputMint,
      inAmount: order.inAmount ?? amount,
      outAmount: order.outAmount ?? null,
      otherAmountThreshold: order.otherAmountThreshold ?? null,
      priceImpact: typeof order.priceImpact === "number" ? order.priceImpact : null,
      inUsdValue: typeof order.inUsdValue === "number" ? order.inUsdValue : null,
      outUsdValue: typeof order.outUsdValue === "number" ? order.outUsdValue : null,
      signatureFeeLamports: typeof order.signatureFeeLamports === "number" ? order.signatureFeeLamports : null,
      signatureFeePayer: order.signatureFeePayer ?? null,
      router: order.router ?? null,
      mode: order.mode ?? null,
      slippageBps: typeof order.slippageBps === "number" ? order.slippageBps : null,
      lastValidBlockHeight: typeof order.lastValidBlockHeight === "number" ? order.lastValidBlockHeight : null,
      errorCode: order.errorCode ?? null,
      errorMessage: order.errorMessage ?? null,
      source: "Jupiter"
    });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    return sendJson(res, timedOut ? 504 : 502, {
      error: timedOut ? "Jupiter took too long to return an order. Retry with a fresh quote." : "Jupiter is temporarily unavailable."
    });
  }
};

"use strict";

const { readJsonBody, sendJson } = require("../lib/http");

const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

module.exports = async function execute(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Use POST to execute a wallet-signed Jupiter order." });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (error) {
    return sendJson(res, error instanceof RangeError ? 413 : 400, {
      error: error instanceof RangeError ? "Signed transaction is too large." : "Provide a valid JSON request."
    });
  }

  const { requestId, signedTransaction } = body;
  if (typeof requestId !== "string" || requestId.length < 8 || requestId.length > 200) {
    return sendJson(res, 400, { error: "The Jupiter order reference is missing or invalid. Request a fresh quote." });
  }
  if (typeof signedTransaction !== "string" || signedTransaction.length > 1_000_000 || !BASE64.test(signedTransaction)) {
    return sendJson(res, 400, { error: "The signed transaction is missing or invalid." });
  }

  const headers = { "Content-Type": "application/json", Accept: "application/json" };
  if (process.env.JUPITER_API_KEY) {
    headers["x-api-key"] = process.env.JUPITER_API_KEY;
  }

  try {
    const response = await fetch("https://api.jup.ag/swap/v2/execute", {
      method: "POST",
      headers,
      body: JSON.stringify({ requestId, signedTransaction }),
      signal: AbortSignal.timeout(20000)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      const message = response.status === 401 || response.status === 403
        ? "Jupiter rejected the request. Check JUPITER_API_KEY in Vercel Environment Variables."
        : response.status === 429
          ? "Jupiter rate limit reached. Request a fresh quote before retrying."
          : "Jupiter could not execute this transaction. Request a fresh quote and try again.";
      return sendJson(res, response.status === 429 ? 429 : 502, { error: message });
    }

    return sendJson(res, 200, {
      status: result.status ?? "Unknown",
      signature: result.signature ?? null,
      code: typeof result.code === "number" ? result.code : null,
      totalInputAmount: result.totalInputAmount ?? null,
      totalOutputAmount: result.totalOutputAmount ?? null,
      inputAmountResult: result.inputAmountResult ?? null,
      outputAmountResult: result.outputAmountResult ?? null,
      error: result.error ?? null,
      source: "Jupiter"
    });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    return sendJson(res, timedOut ? 504 : 502, {
      error: timedOut
        ? "Jupiter execution timed out. Check wallet activity before trying again."
        : "Jupiter is temporarily unavailable. Check wallet activity before retrying."
    });
  }
};

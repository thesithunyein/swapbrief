"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const coingecko = require("../api/coingecko");
const order = require("../api/order");
const execute = require("../api/execute");

const SOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  };
}

function responseRecorder() {
  return {
    statusCode: 0,
    headers: {},
    payload: undefined,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    end(body) {
      this.payload = JSON.parse(body);
    }
  };
}

async function invoke(handler, { method = "GET", query = {}, body } = {}) {
  const res = responseRecorder();
  await handler({ method, query, body }, res);
  return res;
}

async function withFetch(stub, run) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = stub;
  try {
    return await run();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function withEnv(name, value, run) {
  const originalValue = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;

  try {
    return await run();
  } finally {
    if (originalValue === undefined) delete process.env[name];
    else process.env[name] = originalValue;
  }
}

test("CoinGecko maps token and top-pool context with source and retrieval time", async () => {
  await withEnv("COINGECKO_API_KEY", "test-coingecko-key", async () => {
    const calls = [];
    const responses = [
      jsonResponse(200, {
        data: {
          attributes: {
            address: SOL,
            name: "Wrapped SOL",
            symbol: "SOL",
            decimals: 9,
            price_usd: "150.5",
            total_reserve_in_usd: "9000",
            volume_usd: { h24: "1200" },
            last_trade_timestamp: "2026-12-06T12:00:00Z"
          },
          relationships: { top_pools: { data: [{ id: "solana_pool" }] } }
        },
        included: [{
          type: "pool",
          id: "solana_pool",
          attributes: {
            address: "pool-address",
            name: "SOL / USDC",
            reserve_in_usd: "8000",
            volume_usd: { h24: "1100" },
            price_change_percentage: { h24: "2.5" },
            pool_created_at: "2026-01-01T00:00:00Z"
          }
        }]
      }),
      jsonResponse(200, {
        data: {
          attributes: {
            name: "Wrapped SOL",
            symbol: "SOL",
            gt_verified: true,
            gt_score: 88,
            mint_authority: null,
            freeze_authority: null
          }
        }
      })
    ];

    const res = await withFetch(async (url, init) => {
      calls.push({ url: String(url), headers: init.headers });
      return responses.shift();
    }, () => invoke(coingecko, { query: { address: SOL } }));

    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.source, "CoinGecko");
    assert.equal(res.payload.token.address, SOL);
    assert.equal(res.payload.token.priceUsd, "150.5");
    assert.equal(res.payload.token.gtVerified, true);
    assert.equal(res.payload.topPool.name, "SOL / USDC");
    assert.equal(typeof res.payload.fetchedAt, "string");
    assert.equal(calls.length, 2);
    assert.ok(calls.every((call) => call.headers["x-cg-pro-api-key"] === "test-coingecko-key"));
    assert.ok(calls.some((call) => call.url.includes(`/tokens/${SOL}?include=top_pools`)));
    assert.ok(calls.some((call) => call.url.endsWith(`/tokens/${SOL}/info`)));
  });
});

test("CoinGecko reports upstream rate limits without returning partial context", async () => {
  await withEnv("COINGECKO_API_KEY", "test-coingecko-key", async () => {
    const res = await withFetch(
      async () => jsonResponse(429, { error: "rate limited" }),
      () => invoke(coingecko, { query: { address: SOL } })
    );

    assert.equal(res.statusCode, 429);
    assert.match(res.payload.error, /rate limit/i);
    assert.equal(res.payload.token, undefined);
  });
});

test("Jupiter order forwards validated quote parameters and labels the returned order", async () => {
  await withEnv("JUPITER_API_KEY", "test-jupiter-key", async () => {
    let request;
    const res = await withFetch(async (url, init) => {
      request = { url: String(url), headers: init.headers };
      return jsonResponse(200, {
        requestId: "request-12345678",
        transaction: "dW5zaWduZWQ=",
        inputMint: SOL,
        outputMint: USDC,
        inAmount: "1000000000",
        outAmount: "150000000",
        priceImpact: 0.1
      });
    }, () => invoke(order, {
      query: { inputMint: SOL, outputMint: USDC, amount: "1000000000", taker: SOL }
    }));

    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.source, "Jupiter");
    assert.equal(res.payload.requestId, "request-12345678");
    assert.equal(res.payload.outAmount, "150000000");
    assert.ok(request.url.startsWith("https://api.jup.ag/swap/v2/order?"));
    assert.equal(request.headers["x-api-key"], "test-jupiter-key");
  });
});

test("Jupiter returns a walletless estimate without forwarding a taker", async () => {
  let requestUrl;
  const res = await withFetch(async (url) => {
    requestUrl = new URL(String(url));
    return jsonResponse(200, {
      requestId: "quote-12345678",
      transaction: null,
      inputMint: SOL,
      outputMint: USDC,
      inAmount: "1000000000",
      outAmount: "150000000"
    });
  }, () => invoke(order, {
    query: { inputMint: SOL, outputMint: USDC, amount: "1000000000" }
  }));

  assert.equal(res.statusCode, 200);
  assert.equal(res.payload.source, "Jupiter");
  assert.equal(res.payload.transaction, null);
  assert.equal(res.payload.outAmount, "150000000");
  assert.equal(requestUrl.searchParams.has("taker"), false);
});

test("Jupiter order turns upstream rate limits into a recoverable response", async () => {
  await withEnv("JUPITER_API_KEY", undefined, async () => {
    const res = await withFetch(
      async () => jsonResponse(429, { error: "rate limited" }),
      () => invoke(order, {
        query: { inputMint: SOL, outputMint: USDC, amount: "1000000000", taker: SOL }
      })
    );

    assert.equal(res.statusCode, 429);
    assert.match(res.payload.error, /rate limit/i);
  });
});

test("Jupiter execute forwards only the supplied signed payload and reports its result", async () => {
  await withEnv("JUPITER_API_KEY", "test-jupiter-key", async () => {
    let request;
    const res = await withFetch(async (url, init) => {
      request = { url: String(url), headers: init.headers, body: JSON.parse(init.body) };
      return jsonResponse(200, { status: "Success", signature: "signature-123" });
    }, () => invoke(execute, {
      method: "POST",
      body: { requestId: "request-12345678", signedTransaction: "AQID" }
    }));

    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.status, "Success");
    assert.equal(res.payload.signature, "signature-123");
    assert.equal(res.payload.source, "Jupiter");
    assert.equal(request.url, "https://api.jup.ag/swap/v2/execute");
    assert.equal(request.headers["x-api-key"], "test-jupiter-key");
    assert.deepEqual(request.body, { requestId: "request-12345678", signedTransaction: "AQID" });
  });
});

test("Jupiter execute returns a clear rate-limit response", async () => {
  await withEnv("JUPITER_API_KEY", undefined, async () => {
    const res = await withFetch(
      async () => jsonResponse(429, { error: "rate limited" }),
      () => invoke(execute, {
        method: "POST",
        body: { requestId: "request-12345678", signedTransaction: "AQID" }
      })
    );

    assert.equal(res.statusCode, 429);
    assert.match(res.payload.error, /rate limit/i);
  });
});

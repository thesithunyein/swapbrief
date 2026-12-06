"use strict";

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function requestQuery(req) {
  if (req.query) {
    return req.query;
  }
  return Object.fromEntries(new URL(req.url, "http://localhost").searchParams.entries());
}

async function readJsonBody(req, maxBytes = 1_000_000) {
  if (req.body && typeof req.body === "object") {
    return req.body;
  }

  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      throw new RangeError("Request body is too large.");
    }
    chunks.push(chunk);
  }

  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) {
    throw new SyntaxError("Request body is required.");
  }

  return JSON.parse(text);
}

module.exports = {
  readJsonBody,
  requestQuery,
  sendJson
};

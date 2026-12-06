"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const root = path.resolve(__dirname, "..");
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

function loadLocalEnv() {
  const envFile = path.join(root, ".env.local");
  if (!fs.existsSync(envFile)) return;
  for (const rawLine of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator < 1) continue;
    const name = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
    if (!process.env[name]) process.env[name] = value;
  }
}

function serveStatic(req, res, pathname) {
  const routeAliases = {
    "/app": "/app.html",
    "/app/": "/app.html",
    "/docs": "/docs.html",
    "/docs/": "/docs.html",
    "/about": "/about.html",
    "/about/": "/about.html"
  };
  const decodedPath = decodeURIComponent(pathname);
  const requestedPath = routeAliases[decodedPath] ?? (decodedPath === "/" ? "/index.html" : decodedPath);
  const file = path.resolve(root, `.${requestedPath}`);
  const publicRoot = path.resolve(root, "public");
  const publicFile = path.resolve(publicRoot, `.${requestedPath}`);
  const isRootFile = file.startsWith(`${root}${path.sep}`);
  const isPublicFile = publicFile.startsWith(`${publicRoot}${path.sep}`);
  const resolvedFile = isRootFile && fs.existsSync(file) ? file : (isPublicFile ? publicFile : file);
  if ((!isRootFile && !isPublicFile) || !fs.existsSync(resolvedFile) || !fs.statSync(resolvedFile).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  res.writeHead(200, {
    "Content-Type": mimeTypes[path.extname(resolvedFile)] ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff"
  });
  fs.createReadStream(resolvedFile).pipe(res);
}

loadLocalEnv();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname.startsWith("/api/")) {
    const route = path.join(root, `${url.pathname.slice(1)}.js`);
    if (!route.startsWith(path.join(root, "api") + path.sep) || !fs.existsSync(route)) {
      res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "API route not found." }));
      return;
    }
    try {
      await require(route)(req, res);
    } catch (error) {
      console.error("API handler failed:", error);
      if (!res.headersSent) res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "The request could not be completed. Retry." }));
    }
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method not allowed");
    return;
  }
  serveStatic(req, res, url.pathname);
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, "127.0.0.1", () => {
  console.log(`SwapBrief is ready at http://localhost:${port}`);
});

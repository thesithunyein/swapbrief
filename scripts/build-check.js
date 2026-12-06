"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const requiredFiles = [
  "index.html",
  "app.html",
  "docs.html",
  "about.html",
  "app.js",
  "styles.css",
  "favicon.svg",
  "api/coingecko.js",
  "api/order.js",
  "api/execute.js",
  "lib/number-format.js",
  "lib/validation.js",
  "lib/wallet-approval.mjs",
  ".env.example"
];
const staticFiles = [
  "index.html",
  "app.html",
  "docs.html",
  "about.html",
  "app.js",
  "styles.css",
  "favicon.svg",
  "lib/number-format.js",
  "lib/wallet-approval.mjs"
];

const missing = requiredFiles.filter((file) => !fs.existsSync(path.join(root, file)));
if (missing.length) {
  throw new Error(`Build check failed. Missing required files: ${missing.join(", ")}`);
}

const jsFiles = [
  "app.js",
  "lib/number-format.js",
  "api/coingecko.js",
  "api/order.js",
  "api/execute.js",
  "lib/http.js",
  "lib/validation.js",
  "lib/wallet-approval.mjs",
  "scripts/dev.js"
];
for (const file of jsFiles) {
  execFileSync(process.execPath, ["--check", path.join(root, file)], { stdio: "inherit" });
}

const landing = fs.readFileSync(path.join(root, "index.html"), "utf8");
const app = fs.readFileSync(path.join(root, "app.html"), "utf8");
const appJs = fs.readFileSync(path.join(root, "app.js"), "utf8");
const docs = fs.readFileSync(path.join(root, "docs.html"), "utf8");
const about = fs.readFileSync(path.join(root, "about.html"), "utf8");
const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
if (!css.includes("#5167FC")) {
  throw new Error("Build check failed. The selected brand blue is missing from styles.css.");
}
for (const [page, requiredText] of [
  [landing, "Know what you’re signing"],
  [landing, 'href="/app"'],
  [landing, 'href="/docs"'],
  [landing, 'class="brand-mark brand-mark-motion"'],
  [landing, "A clearer swap, in three steps."],
  [landing, "how-step-featured"],
  [landing, "footer-wordmark"],
  [landing, "footer-column"],
  [app, 'id="swap-form"'],
  [app, "Review"],
  [app, "Get quote"],
  [app, "Sign and execute in wallet"],
  [app, 'data-token-icon="input"'],
  [app, 'data-token-icon="output"'],
  [app, 'class="context-disclosure"'],
  [app, "On-chain data powered by"],
  [app, 'src="/landing-visuals/coingecko-logo.svg"'],
  [app, 'id="context-address"'],
  [app, "static.datapi.jup.ag/token-icons/"],
  [landing, "static.datapi.jup.ag/token-icons/"],
  [landing, "/landing-visuals/swapbrief-crystal.png"],
  [landing, "/landing-visuals/coingecko-logo.svg"],
  [landing, "/landing-visuals/jupiter-logo.png"],
  [landing, "/landing-visuals/wallet-cards.svg"],
  [docs, "SWAPBRIEF DOCUMENTATION"],
  [docs, 'id="troubleshooting"'],
  [docs, 'id="local-setup"'],
  [docs, "Understand the quote"],
  [landing, "Questions, answered."],
  [about, "What is SwapBrief?"],
  [about, "SwapBrief is a Solana swap briefing app"]
]) {
  if (!page.includes(requiredText)) {
    throw new Error(`Build check failed. Missing page content: ${requiredText}`);
  }
}
if (!appJs.includes("signAndSubmitReviewedTransaction({")) {
  throw new Error("Build check failed. The swap flow must use the tested wallet-approval boundary.");
}
if (/\bfaq\b|frequently asked/i.test(docs)) {
  throw new Error("Build check failed. The documentation page must not include FAQ content.");
}
if (app.includes("SWAPBRIEF APP") || app.includes("Review before you sign.") || app.includes("Read the guide")) {
  throw new Error("Build check failed. The swap page must not include the promotional intro.");
}
if (/\bmarket context\b|\bhow it works\b|\bfaq\b|\bdocumentation\b/i.test(app)) {
  throw new Error("Build check failed. The swap app must only contain the swap workflow.");
}
if (about.includes("/landing-visuals/")) {
  throw new Error("Build check failed. Landing artwork must not appear on the text-only About page.");
}
for (const file of [
  "public/landing-visuals/swapbrief-crystal.png",
  "public/landing-visuals/coingecko-logo.svg",
  "public/landing-visuals/jupiter-logo.png",
  "public/landing-visuals/wallet-cards.svg"
]) {
  if (!fs.existsSync(path.join(root, file))) {
    throw new Error(`Build check failed. Missing supplied visual asset: ${file}`);
  }
}

const outputDirectory = path.join(root, "dist");
fs.mkdirSync(outputDirectory, { recursive: true });
for (const file of staticFiles) {
  const destination = path.join(outputDirectory, file);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(path.join(root, file), destination);
}
fs.cpSync(path.join(root, "public"), outputDirectory, { recursive: true });

console.log("SwapBrief static app assets and serverless API sources passed build checks.");

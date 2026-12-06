"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const requiredFiles = [
  "index.html",
  "app.js",
  "styles.css",
  "favicon.svg",
  "api/coingecko.js",
  "api/order.js",
  "api/execute.js",
  "lib/number-format.js",
  "lib/validation.js",
  ".env.example"
];
const staticFiles = [
  "index.html",
  "app.js",
  "styles.css",
  "favicon.svg",
  "lib/number-format.js"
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
  "scripts/dev.js"
];
for (const file of jsFiles) {
  execFileSync(process.execPath, ["--check", path.join(root, file)], { stdio: "inherit" });
}

const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
if (!css.includes("#5167FC")) {
  throw new Error("Build check failed. The selected brand blue is missing from styles.css.");
}
for (const requiredText of [
  "CoinGecko",
  "Jupiter",
  "Your transaction, in plain language",
  "Sign and execute in wallet",
  'id="how-it-works"',
  'id="docs"',
  'id="faq"',
  "Does connecting my wallet approve a swap?"
]) {
  if (!html.includes(requiredText)) {
    throw new Error(`Build check failed. Missing UI text: ${requiredText}`);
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

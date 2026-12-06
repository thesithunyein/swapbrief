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

const landing = fs.readFileSync(path.join(root, "index.html"), "utf8");
const app = fs.readFileSync(path.join(root, "app.html"), "utf8");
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
  [app, 'id="swap-form"'],
  [app, "Your transaction, in plain language"],
  [app, "Sign and execute in wallet"],
  [app, 'data-token-icon="input"'],
  [app, 'data-token-icon="output"'],
  [app, "static.datapi.jup.ag/token-icons/"],
  [landing, "static.datapi.jup.ag/token-icons/"],
  [docs, "SWAPBRIEF DOCUMENTATION"],
  [docs, "Frequently asked."],
  [about, "WHY SWAPBRIEF"],
  [about, "Unknown means unknown."],
  [about, "/about-visuals/swapbrief-crystal.png"],
  [about, "/about-visuals/icon-lock.png"]
]) {
  if (!page.includes(requiredText)) {
    throw new Error(`Build check failed. Missing page content: ${requiredText}`);
  }
  for (const file of [
    "public/about-visuals/swapbrief-crystal.png",
    "public/about-visuals/swapbrief-loop.png",
    "public/about-visuals/icon-lock.png",
    "public/about-visuals/icon-percent.png",
    "public/about-visuals/icon-shield.png",
    "public/about-visuals/icon-chart.png"
  ]) {
    if (!fs.existsSync(path.join(root, file))) {
      throw new Error(`Build check failed. Missing supplied visual asset: ${file}`);
    }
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

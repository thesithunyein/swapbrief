# SwapBrief

SwapBrief explains a proposed Solana swap before you approve it. CoinGecko context, Jupiter's live order, and the decoded unsigned transaction are shown as separate sources. Your wallet signs; SwapBrief never holds keys or submits a trade without your explicit approval.

## In-app guide

The [landing page](https://swapbrief.vercel.app/) links to the [swap app](https://swapbrief.vercel.app/app), [documentation](https://swapbrief.vercel.app/docs), and [About page](https://swapbrief.vercel.app/about). The app explains the wallet, quote, instruction review, and explicit approval flow; the docs cover data sources, privacy, missing data, and the limits of transaction interpretation. The About page briefly explains what SwapBrief is and how it works.

The SOL and USDC token icons are served from Jupiter token metadata and are decorative; token names remain visible beside them.

## Product preview

Screenshot placeholders (replace these with captures from the deployed app):

![Swap review screenshot placeholder](public/screenshots/swap-review-placeholder.svg)

![Instruction review screenshot placeholder](public/screenshots/instruction-review-placeholder.svg)

![Mobile briefing screenshot placeholder](public/screenshots/mobile-briefing-placeholder.svg)

## Run locally

Requirements: Node.js 20 or newer. The app uses Node's built-in server and test runner; no package installation is required.

```bash
npm run dev
```

Open `http://localhost:3000`. To enable live token context, copy `.env.example` to `.env.local` and add a CoinGecko API key. Jupiter may work without a key under its keyless limits; if it rejects requests, add `JUPITER_API_KEY` too. Never put either key in client-side code or commit `.env.local`.

```bash
npm test
npm run build
```

## How CoinGecko API is used

The server-side `/api/coingecko` route requests CoinGecko Pro on-chain token data and token metadata for the supplied Solana mint. It presents price, market cap/FDV, volume, aggregate reserve, the top pool, GT verification/score fields, and authority fields only when CoinGecko returns them. It does not turn these fields into a safety verdict. Unavailable, missing, or stale data is labeled rather than filled with sample values.

Set `COINGECKO_API_KEY` in `.env.local` for local work and in Vercel Project Settings → Environment Variables for production. The key is sent to CoinGecko from the server with `x-cg-pro-api-key` and is never exposed to the browser.

## How Solana is used

The app connects to a browser wallet such as Phantom on Solana mainnet. It asks Jupiter Swap API v2 for an unsigned order, decodes the version-0 transaction's top-level program instructions, and displays recognized instruction types alongside explicit unknown-program entries. The user reviews the order and clicks **Sign and execute**; only then does the wallet sign and the server forward the signed transaction plus Jupiter request ID to `/execute`.

SOL and USDC are the initial pair. The browser loads a pinned `@solana/web3.js` release from a public CDN to deserialize Jupiter's version-0 transaction and resolve address lookup tables through PublicNode's public Solana mainnet RPC. If the CDN or RPC is unavailable, the app does not show an incomplete instruction summary or enable signing. A quote is refreshed after 30 seconds in the app, and Jupiter's execution response and explorer link are shown separately from CoinGecko data.

## Environment variables

| Variable | Required | Purpose |
|---|---:|---|
| `COINGECKO_API_KEY` | For token context | Server-side CoinGecko Pro access |
| `JUPITER_API_KEY` | Only if Jupiter requires it for your account/rate limits | Server-side Swap API v2 access |

Add production values in Vercel's Environment Variables UI. Do not send API keys in chat, add them to `.env.example`, or expose them through `NEXT_PUBLIC_*`.

## Demo checklist

- [ ] Open the app and confirm the source labels are visible.
- [ ] Connect a Solana wallet; verify the address is truncated in the UI.
- [ ] Request CoinGecko context for a supported mint; inspect missing/unverified fields as unknown.
- [ ] Request a Jupiter quote and compare its amount/route label with the transaction briefing.
- [ ] Review every instruction, including any unknown program ID.
- [ ] Sign only from the wallet prompt; reject it once to verify cancel handling.
- [ ] If signing is approved, verify the execution result and explorer link.
- [ ] Try a bad mint, missing API key, rate-limit response, and stale quote to verify recovery states.
- [ ] Check the layout at 375 px, 768 px, and 1280 px.

## Deployment

The project is a static HTML app with Vercel Node functions in `/api`. Connect the GitHub repository `thesithunyein/swapbrief` to a Vercel project, set the environment variables above, and deploy. API keys must be entered only in Vercel's project settings.

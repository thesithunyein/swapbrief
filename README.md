<p align="center">
  <img src="favicon.svg" alt="SwapBrief logo" width="72" height="72">
</p>

<h1 align="center">SwapBrief</h1>

<p align="center">
  <strong>Know what you're signing.</strong><br>
  A plain-language briefing for Solana swaps, before your wallet asks you to approve.
</p>

<p align="center">
  <a href="https://swapbrief.vercel.app/">Live site</a> ·
  <a href="https://swapbrief.vercel.app/app">Open the app</a> ·
  <a href="https://swapbrief.vercel.app/docs">Product docs</a> ·
  <a href="https://swapbrief.vercel.app/about">About</a>
</p>

---

## The problem

A swap screen can show a token pair, price, and route while leaving a beginner to interpret the transaction their wallet is actually being asked to sign. Market information, a quote, and transaction instructions are related—but they are not interchangeable, and none alone proves that a transaction is safe.

## Who it's for

SwapBrief is for people using Solana wallets who want a clearer explanation of a proposed swap before they make their own signing decision. The first experience focuses on SOL and USDC, with optional CoinGecko context for a Solana token mint.

## What it does

SwapBrief brings three independently sourced views into one review flow:

1. **Market context:** optional token and pool data from CoinGecko.
2. **Live order:** a Jupiter Swap API v2 order, with quote details kept distinct from market data.
3. **Transaction briefing:** a deterministic summary of recognized top-level instructions in the exact unsigned version-0 transaction. Unknown programs are shown as unknown, with their program address.

After review, the user explicitly chooses **Sign and execute** in the app and approves signing in their wallet. Only the wallet-signed transaction is forwarded to Jupiter for execution. SwapBrief does not hold keys, sign transactions, or initiate trades on its own.

## Why SwapBrief

- **Explain the proposed transaction, not just the token.** The briefing is based on the exact unsigned order returned for the requested swap.
- **Keep sources separate.** CoinGecko market context, Jupiter order data, decoded instructions, and execution results are labeled independently.
- **Be clear about uncertainty.** Missing context and unknown instructions are not converted into reassuring guesses or safety scores.
- **Keep the user in control.** The user reviews the order and must approve signing through their own wallet.

SwapBrief is an explainer, not a transaction simulator, auditor, investment recommendation, or safety guarantee. A familiar instruction label does not guarantee that an entire transaction is harmless.

## Product flow

```mermaid
flowchart TD
    U[User chooses a swap] --> W[Connect Solana wallet]
    W --> C{Optional token context?}
    C -->|Yes| CG[Server route requests CoinGecko data]
    CG --> CTX[Show timestamped context or explicit error]
    C -->|Skip| J
    CTX --> J[Jupiter Swap API v2 returns unsigned order]
    J --> D[Browser decodes supported top-level instructions]
    D --> R[Review quote, instructions, and unknown programs]
    R --> A{User explicitly approves?}
    A -->|No| X[Stop; wallet does not sign]
    A -->|Yes| S[Wallet signs the transaction]
    S --> E[Server forwards signed transaction to Jupiter execute]
    E --> O[Show Jupiter execution result and explorer link]
```

### System architecture

```mermaid
flowchart LR
    subgraph Browser["Browser — user-controlled"]
        UI[Static HTML and CSS]
        APP[app.js — wallet, quote, review states]
        DEC[Version-0 transaction decoding]
        WALLET[Solana wallet signs only after approval]
        RPC[Public Solana mainnet RPC<br/>address lookup tables]
        CDN[Versioned web3.js CDN]
        UI --> APP
        APP --> DEC
        APP <--> WALLET
        DEC --> RPC
        DEC --> CDN
    end

    subgraph Vercel["Vercel — serverless API"]
        ORDER["GET /api/order"]
        EXEC["POST /api/execute"]
        CONTEXT["GET /api/coingecko"]
        ENV[Server-side environment variables]
        ORDER --> ENV
        EXEC --> ENV
        CONTEXT --> ENV
    end

    JUPITER[Jupiter Swap API v2]
    COINGECKO[CoinGecko Pro API]
    APP --> ORDER
    ORDER --> JUPITER
    JUPITER --> ORDER
    WALLET --> EXEC
    EXEC --> JUPITER
    JUPITER --> EXEC
    APP --> CONTEXT
    CONTEXT --> COINGECKO
    COINGECKO --> CONTEXT
```

The browser never receives provider API keys. The transaction is not sent to `/api/execute` until after the wallet returns a signed transaction. The instruction summary covers supported top-level instructions; it is not a full simulation or proof of behavior for every program.

## Product pages

- `/` — product introduction, source overview, and centered FAQ.
- `/app` — the swap review flow, with optional CoinGecko context in a collapsed disclosure.
- `/docs` — product behavior, data sources, limitations, and privacy.
- `/about` — a short, text-first description of SwapBrief.

## Run locally

**Requirements:** Node.js 20 or newer. The project uses Node's built-in server and test runner; no package installation is required.

```bash
npm run dev
```

Open `http://localhost:3000`. To enable live CoinGecko context, copy `.env.example` to `.env.local` and add a CoinGecko API key. Jupiter may work without a key under its keyless limits; if it rejects requests, add `JUPITER_API_KEY` as well. Never put provider keys in client-side code or commit `.env.local`.

```bash
npm test
npm run build
```

## Configuration

| Variable | Required | Purpose |
|---|---|---|
| `COINGECKO_API_KEY` | For optional token context | Server-side CoinGecko Pro access |
| `JUPITER_API_KEY` | If required by your Jupiter account or rate limits | Server-side Jupiter Swap API access |

For production, configure these in Vercel Project Settings → Environment Variables. Do not paste keys into issues, pull requests, or chat. `.env.example` contains names only.

## Data sources and Solana

### CoinGecko

The server-side `/api/coingecko` route requests CoinGecko Pro on-chain token data and token metadata for a supplied Solana mint. Available fields can include price, market cap/FDV, volume, aggregate reserve, top-pool details, verification/score fields, and authority fields. The response includes a fetch timestamp. Missing fields are kept empty; this data is market context, not a transaction simulation or safety verdict.

The app places a linked “On-chain data powered by” CoinGecko attribution beside the returned context, following the [CoinGecko attribution guide](https://brand.coingecko.com/resources/attribution-guide).

### Jupiter

`/api/order` validates the mint addresses, amount, and wallet address before requesting a Swap API v2 `/order`. The browser reviews the returned unsigned transaction. After explicit user approval and wallet signing, `/api/execute` validates the request shape and forwards the signed transaction and Jupiter request ID to `/execute`. Jupiter's execution response is shown separately from CoinGecko data.

### Solana wallet and instruction review

The browser connects to a compatible Solana wallet such as Phantom on mainnet. A pinned `@solana/web3.js` release loaded from a public CDN is used to deserialize the version-0 transaction; a public Solana RPC resolves address lookup tables. If decoding dependencies or lookup-table resolution fail, the app does not present an incomplete instruction summary as complete or enable signing. SOL and USDC are the initial swap pair.

## Security and privacy

<p align="center">
  <img src="public/landing-visuals/security-shield.svg" alt="Shield icon" width="40" height="40">
</p>

- **No custody:** SwapBrief does not ask for or store seed phrases or private keys.
- **Wallet approval required:** only the connected wallet can sign; the user can reject its prompt.
- **No autonomous trades:** the app does not schedule or initiate swaps in the background.
- **Server-side secrets:** provider keys are read from server environment variables and are not intentionally returned to the browser.
- **Source separation:** market context, Jupiter quote/order, instruction summary, and execution status are distinct.
- **Unknown means unknown:** an unrecognized program is identified, not declared safe.
- **Deployment headers:** Vercel sets `X-Content-Type-Options`, `Referrer-Policy`, and a restrictive `Permissions-Policy`.

These are design boundaries, not a guarantee that the application, wallet, dependencies, providers, RPC, or transaction is free of vulnerabilities or risk. Review every wallet prompt and confirm transaction details independently. See [SECURITY.md](SECURITY.md) for vulnerability reporting.

## Repository structure

```text
.
├── about.html                 # About page
├── app.html                   # Swap app markup
├── app.js                     # Wallet, order, review, and execution UI
├── docs.html                  # Product documentation page
├── index.html                 # Landing page
├── favicon.svg                # Brand mark and site icon
├── styles.css                 # Shared responsive styles
├── api/
│   ├── coingecko.js           # CoinGecko context proxy
│   ├── execute.js             # Wallet-signed Jupiter execution proxy
│   └── order.js               # Jupiter order proxy
├── lib/
│   ├── http.js                # Shared HTTP helpers
│   ├── number-format.js       # Display formatting
│   └── validation.js          # Input validation
├── public/
│   ├── landing-visuals/       # Local source marks and product artwork
│   └── screenshots/           # Screenshot slots (currently placeholders)
├── scripts/
│   ├── build-check.js         # Static app and serverless source checks
│   └── dev.js                 # Local Node development server
├── test/                      # Node test-runner tests
├── .env.example               # Safe environment-variable template
├── PROJECT.md                 # Product brief and scope
└── vercel.json                # Routes, build output, and response headers
```

## Screenshots

The current image files are labeled placeholders, not captured product screenshots. Replace them with real captures before using them as evidence in a launch or submission.

![Swap review placeholder](public/screenshots/swap-review-placeholder.svg)

![Instruction review placeholder](public/screenshots/instruction-review-placeholder.svg)

![Mobile briefing placeholder](public/screenshots/mobile-briefing-placeholder.svg)

## Demo checklist

- [ ] Open the app and confirm CoinGecko, Jupiter, and execution results have distinct source labels.
- [ ] Connect a Solana wallet; verify the address is displayed without exposing more than needed.
- [ ] Request optional context for a supported mint; check that missing fields remain unknown.
- [ ] Request a Jupiter order and review amounts, route details, and the instruction summary.
- [ ] Confirm unknown programs are visible and not labeled safe.
- [ ] Reject the wallet prompt once and verify the app does not submit a transaction.
- [ ] If approving, verify the execution result and explorer link.
- [ ] Try invalid input, unavailable providers, rate limits, and stale quotes; confirm recovery states.
- [ ] Inspect the layout at 375 px, 768 px, and 1280 px.

## Deploy

This is a static HTML/CSS/JavaScript app with Vercel Node functions in `/api`. Connect `thesithunyein/swapbrief` to Vercel, configure the environment variables above in the Vercel project settings, and deploy. Do not commit production secrets.

## Contributing

Bug reports and focused improvements are welcome. Before opening a pull request, run `npm test` and `npm run build`, describe the user-facing change, and avoid including secrets, real wallet credentials, or personal transaction data. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## License

This project is released under the MIT License. See [LICENSE](LICENSE).

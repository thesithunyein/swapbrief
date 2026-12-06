# SwapBrief

SwapBrief is a consumer-oriented Solana swap briefing. It puts independent market context, the live Jupiter order, and a deterministic explanation of the exact unsigned transaction in one review flow before the wallet asks the user to sign.

## Product track

Consumer Apps.

## User problem

Swap interfaces show a price and a route, but beginners still have to interpret the transaction their wallet is asking them to sign. SwapBrief explains the proposed action in plain language while keeping market data, quote data, and transaction instructions separate.

## Core flow

1. Connect a Solana wallet and select a token pair.
2. Load optional CoinGecko token and top-pool context. Missing, stale, unverified, or unknown fields remain explicit.
3. Request an executable Jupiter Swap API v2 order.
4. Decode the exact unsigned transaction and list supported instructions. Unknown programs are shown as unknown with their program address; they are never described as safe.
5. Require a deliberate user action and wallet signature before forwarding the signed transaction to Jupiter `/execute`.
6. Show Jupiter's execution result and explorer link as a separate source.

## Product boundaries

- No custody, private-key collection, autonomous trading, or automatic signing.
- No safety guarantees, token risk score, or claim that a transaction is harmless.
- A quote is not a guarantee of execution or a final price.
- Market context from CoinGecko is not a transaction simulation.
- The wallet is the final authority for signing. The user can reject the prompt.
- API keys stay in server-side environment variables and are never included in the browser bundle.

## MVP scope

- Solana mainnet.
- SOL and USDC as the initial token pair, with support for entering a Solana mint for CoinGecko context.
- CoinGecko Pro on-chain token data, token metadata, and the most liquid included pool.
- Jupiter Swap API v2 `/order` and `/execute`.
- Deterministic top-level program and instruction summaries from the unsigned version-0 transaction.
- Responsive single-page UI with explicit loading, empty, error, success, and stale-data states.

## Deferred

- Additional chains and token lists.
- Automated safety scoring or security guarantees.
- Portfolio tracking, transaction history, and analytics dashboards.
- Background or scheduled trading.

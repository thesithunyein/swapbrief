# Security Policy

## Scope

This policy covers the SwapBrief source code and the deployed application at <https://swapbrief.vercel.app/>. It does not cover third-party wallets, CoinGecko, Jupiter, Solana RPC providers, or their infrastructure.

## Report a vulnerability

Please do not publish exploitable details in a public issue. If private vulnerability reporting is enabled for this repository, use GitHub's **Report a vulnerability** flow under the repository's Security tab. Otherwise, contact the repository maintainers privately through their GitHub profile and include a concise description, impact, and safe reproduction steps. Do not include seed phrases, private keys, or another person's private data.

There is no published bug-bounty program or guaranteed response time. Please allow maintainers a reasonable opportunity to investigate and coordinate a fix before public disclosure.

## Security boundaries

SwapBrief does not custody funds or request private keys. The connected wallet controls signing. CoinGecko market context and the instruction summary are informational; neither is a security audit, simulation, or guarantee that a transaction is safe. Always review the transaction in your wallet before signing.

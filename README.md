# Tracker Sepolia dashboard

React, Vite, and Tailwind dashboard for ERC-20 approvals and a Sepolia Distributor contract.

For a client-facing product overview and suggested demo flow, see [CLIENT_DEMO.md](./CLIENT_DEMO.md).

## Run locally

1. Copy `.env.example` to `.env`.
2. Set `VITE_TOKEN_ADDRESS`, `VITE_MOCK_APP_ADDRESS`, and `VITE_DISTRIBUTOR_ADDRESS`.
3. Run `npm install`, then `npm run dev`.

The app loads `(token, owner)` pairs from the `uniqueOwners` query at `VITE_SUBGRAPH_ENDPOINT`, then every 60 seconds reads each token's `balanceOf(owner)` and `allowance(owner, MockApp)`. It aggregates `min(balance, allowance)` across all pairs, normalizing each token by its decimals and assuming a $1 price per token. The chart shows this estimated transferable value over time. It uses three Sepolia RPC endpoints and falls back between them when one is unavailable. Set `VITE_SEPOLIA_RPC_URL`, `VITE_SEPOLIA_RPC_URL_2`, and `VITE_SEPOLIA_RPC_URL_3` in `.env` to override them.

The dashboard has ten client demo logins defined in `src/demoAccounts.ts`. They are a client-side view-access gate only; the credentials are included in the frontend bundle and must not be used as real authentication. Demo logins do not grant transaction privileges. Execute requires the MockApp owner wallet, while Distribute requires the developer wallet, and both require Sepolia.

## Contract ABIs

The app uses the supplied ABI files in `src/abis/`. Distributor ratios come from `devBps()` and `marketingBps()` and are displayed as percentages using the contract's 10,000-basis-point denominator. The distribute button calls `distribute([VITE_TOKEN_ADDRESS])`.

The Execute button calls `withdraw(target, data)` on the configured MockApp. It prompts for the target address and 0x-prefixed calldata, and is enabled only for the connected MockApp owner.

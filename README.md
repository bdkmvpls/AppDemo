# Orbit Sepolia dashboard

React, Vite, and Tailwind dashboard for ERC-20 approvals and a Sepolia Distributor contract.

## Run locally

1. Copy `.env.example` to `.env`.
2. Set `VITE_TOKEN_ADDRESS`, `VITE_MOCK_APP_ADDRESS`, and `VITE_DISTRIBUTOR_ADDRESS`.
3. Set `VITE_APPROVAL_START_BLOCK` to the token deployment block (or the earliest block to include).
4. Run `npm install`, then `npm run dev`.

The app reads ERC-20 `Approval(owner, spender, value)` logs for the configured MockApp spender and reconstructs the latest allowance for each owner. Its chart samples the combined current allowance across those events. A public Sepolia RPC endpoint is used by default; set `VITE_SEPOLIA_RPC_URL` to your own endpoint if needed.

Wallet connection uses an injected EIP-1193 wallet. Transactions are enabled only when the connected wallet matches `devAddr()` and is on Sepolia.

## Distributor ABI assumptions

The app expects `devAddr()`, `marketingAddr()`, `devRatio()`, `marketingRatio()`, and no-argument `distribute()`. Ratio return values are displayed as whole-number percentages. Update `distributorAbi` and its reads in `src/App.tsx` to match the deployed contract if its ABI differs.

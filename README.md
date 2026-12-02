# Orbit Sepolia dashboard

React, Vite, and Tailwind dashboard for ERC-20 approvals and a Sepolia Distributor contract.

## Run locally

1. Copy `.env.example` to `.env`.
2. Set `VITE_TOKEN_ADDRESS`, `VITE_MOCK_APP_ADDRESS`, and `VITE_DISTRIBUTOR_ADDRESS`.
3. Set `VITE_APPROVAL_START_BLOCK` to the token deployment block (or the earliest block to include).
4. Run `npm install`, then `npm run dev`.

The app reads ERC-20 `Approval(owner, spender, value)` logs for the configured MockApp spender and reconstructs the latest allowance for each owner. Its chart samples the combined current allowance across those events. It uses three Sepolia RPC endpoints and falls back between them when one is unavailable. Set `VITE_SEPOLIA_RPC_URL`, `VITE_SEPOLIA_RPC_URL_2`, and `VITE_SEPOLIA_RPC_URL_3` in `.env` to override them.

Wallet connection uses an injected EIP-1193 wallet. Transactions are enabled only when the connected wallet matches `devAddr()` and is on Sepolia.

## Contract ABIs

The app uses the supplied ABI files in `src/abis/`. Distributor ratios come from `devBps()` and `marketingBps()` and are displayed as percentages using the contract's 10,000-basis-point denominator. The distribute button calls `distribute([VITE_TOKEN_ADDRESS])`.

The Execute button calls `withdraw(target, data)` on the configured MockApp. It prompts for the target address and 0x-prefixed calldata, and is enabled only for the connected MockApp owner.

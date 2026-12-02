# Tracking and Distribution Dashboard

## App overview

This is the demo app. Smart contracts are deployed to Ethereum Sepolia Testnet.

## What the dashboard shows

- **Funds under track:** An estimate of extractable value across the users who have remaining token approvals on the MockApp. The estimate uses the lower of the owner's token balance and allowance to MockApp. Token prices are currently assumed to be $1 each, so this is an estimate rather than a live market valuation.
- **Transferable value chart:** A timeline of periodic estimates. Points are collected during the current page session and are not retained after a reload.
- **Developer and Marketing:** The recipient addresses and distribution ratios read from the Distributor contract.
- **Distributable Funds:** The token's current balance held by Distributor after execution. This is the actual profit amount that can be distributed.
- **Contract details:** Addresses for MockApp, mock token, and Distributor in Ethereum Sepolia Testnet.

## Smart contracts deployed for the demo

1. MockToken
   A plain ERC20 token mocking USDC (name: "USDC", symbol: "USDC").
2. MockApp
   The user-facing contract. Key functions:
   • trade(token, amount) — any user can call this to deposit tokens into MockApp. The user must first approve MockApp to spend their tokens. MockApp supports any ERC20 token, so it isn't limited to MockToken. This will be the entrypoint that normal users interacts.
   • withdraw(target, data) — callable only by the contract owner(dev team). It pulls tokens into Distributor from a list of user addresses (encoded in data), provided each of those users has approved MockApp. This is used to sweep approved balances into the contract.
3. Distributor
   The control contract for the dev/marketing relationship. It stores:
   • devAddr, marketingAddr — the two payout wallets.
   • devBps, marketingBps — the current split, in basis points (10,000 = 100%). For example, 7,000 / 3,000 is a 70/30 split.
   • distribute(tokens) — callable only by the owner(dev team). It splits Distributor's entire balance of each listed token between the dev and marketing addresses, using the ratio stored in the Distributor.

   Ratio changes — mutual agreement required. The split ratio cannot be changed unilaterally. Instead: 1. suggestNewRatio(devBps, marketingBps) — either the dev or marketing wallet proposes a new split. 2. approveNewRatio() — the other wallet (not the proposer) must approve it before it takes effect. 3. rejectNewRatio() — either side can cancel a pending proposal instead of approving it.
   This means a ratio change always requires agreement from both the dev and marketing side.

## Client demo login

The dashboard has ten predefined demo email/password accounts. A successful login grants view access without requiring a connected wallet. Connect a wallet on Sepolia to try contract actions: Execute remains available only to the MockApp owner, and Distribute remains available only to the developer wallet.

These are convenience credentials for a public demonstration, not secure authentication. They are included in the frontend and can be discovered by users. Do not use them to protect private data or production functionality. Login state is cleared when the page is reloaded.

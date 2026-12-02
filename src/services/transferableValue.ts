import { getAddress, isAddress, type Address, type PublicClient } from "viem";
import tokenAbi from "../abis/token.json";

const subgraphEndpoint =
  import.meta.env.VITE_SUBGRAPH_ENDPOINT || "https://api.studio.thegraph.com/query/1724371/testnet/version/latest";
const ownerPageSize = 1_000;
const amountPrecision = 18;
const batchSize = 20;

type OwnerToken = { token: Address; owner: Address };

export type TransferableValueSnapshot = {
  totalUsd: bigint;
  ownerCount: number;
  tokenCount: number;
};

async function fetchUniqueOwners(): Promise<OwnerToken[]> {
  const owners = new Map<string, OwnerToken>();

  for (let skip = 0; ; skip += ownerPageSize) {
    const response = await fetch(subgraphEndpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        query: "query UniqueOwners($first: Int!, $skip: Int!) { uniqueOwners(first: $first, skip: $skip) { token owner } }",
        variables: { first: ownerPageSize, skip },
      }),
    });
    if (!response.ok) throw new Error(`The Graph request failed (${response.status}).`);

    const payload: unknown = await response.json();
    if (!payload || typeof payload !== "object") throw new Error("The Graph returned an invalid response.");
    const body = payload as { data?: unknown; errors?: unknown };
    if (Array.isArray(body.errors) && body.errors.length > 0) {
      const messages = body.errors.map((error: unknown) => {
        if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
          return error.message;
        }
        return "GraphQL query failed.";
      });
      throw new Error(messages.join("; "));
    }

    if (!body.data || typeof body.data !== "object" || !("uniqueOwners" in body.data)) {
      throw new Error("The Graph response did not include uniqueOwners.");
    }
    const rows = (body.data as { uniqueOwners?: unknown }).uniqueOwners;
    if (!Array.isArray(rows)) throw new Error("The Graph returned an invalid uniqueOwners list.");

    for (const row of rows) {
      if (!row || typeof row !== "object") throw new Error("The Graph returned an invalid owner record.");
      const entry = row as { token?: unknown; owner?: unknown };
      if (
        typeof entry.token !== "string" ||
        !isAddress(entry.token) ||
        typeof entry.owner !== "string" ||
        !isAddress(entry.owner)
      ) {
        throw new Error("The Graph returned an invalid token or owner address.");
      }
      const token = getAddress(entry.token);
      const owner = getAddress(entry.owner);
      owners.set(`${token.toLowerCase()}:${owner.toLowerCase()}`, { token, owner });
    }

    if (rows.length < ownerPageSize) break;
  }

  return Array.from(owners.values());
}

function toUsdAmount(amount: bigint, decimals: number) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) {
    throw new Error(`Token returned invalid decimals: ${decimals}.`);
  }
  const shift = amountPrecision - decimals;
  return shift >= 0 ? amount * 10n ** BigInt(shift) : amount / 10n ** BigInt(-shift);
}

export async function fetchTransferableValueSnapshot(
  client: PublicClient,
  spender: Address,
  blockNumber: bigint,
): Promise<TransferableValueSnapshot> {
  const ownerTokens = await fetchUniqueOwners();
  const tokenAddresses = Array.from(new Map(
    ownerTokens.map(({ token }) => [token.toLowerCase(), token]),
  ).values());
  const decimalsByToken = new Map<string, number>();

  for (let offset = 0; offset < tokenAddresses.length; offset += batchSize) {
    const batch = tokenAddresses.slice(offset, offset + batchSize);
    const metadata = await Promise.all(batch.map(async (token) => ({
      token,
      decimals: await client.readContract({
        address: token,
        abi: tokenAbi,
        functionName: "decimals",
        blockNumber,
      }),
    })));
    for (const { token, decimals } of metadata) {
      if (typeof decimals !== "number") throw new Error(`Token ${token} returned invalid decimals.`);
      decimalsByToken.set(token.toLowerCase(), decimals);
    }
  }

  let totalUsd = 0n;
  for (let offset = 0; offset < ownerTokens.length; offset += batchSize) {
    const batch = ownerTokens.slice(offset, offset + batchSize);
    const amounts = await Promise.all(batch.map(async ({ token, owner }) => {
      const [balance, allowance] = await Promise.all([
        client.readContract({
          address: token,
          abi: tokenAbi,
          functionName: "balanceOf",
          args: [owner],
          blockNumber,
        }),
        client.readContract({
          address: token,
          abi: tokenAbi,
          functionName: "allowance",
          args: [owner, spender],
          blockNumber,
        }),
      ]);
      if (typeof balance !== "bigint" || typeof allowance !== "bigint") {
        throw new Error(`Token ${token} returned invalid balance or allowance data.`);
      }
      return { token, balance, allowance };
    }));

    for (const { token, balance, allowance } of amounts) {
      const transferable = balance < allowance ? balance : allowance;
      const decimals = decimalsByToken.get(token.toLowerCase());
      if (decimals === undefined) throw new Error(`Missing decimals for token ${token}.`);
      totalUsd += toUsdAmount(transferable, decimals);
    }
  }

  return {
    totalUsd,
    ownerCount: new Set(ownerTokens.map(({ owner }) => owner.toLowerCase())).size,
    tokenCount: tokenAddresses.length,
  };
}

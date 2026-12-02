import { useCallback, useEffect, useState } from "react";
import { Activity, Coins, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  fallback,
  getAddress,
  http,
  isAddress,
  isHex,
  parseAbi,
  type Address,
  type Log,
} from "viem";
import appAbi from "./abis/app.json";
import distributorAbi from "./abis/distributor.json";
import tokenAbi from "./abis/token.json";
import { ApprovalChart } from "./components/ApprovalChart";
import { DashboardHeading } from "./components/DashboardHeading";
import { DistributorPanel } from "./components/DistributorPanel";
import { MetricCard } from "./components/MetricCard";
import { SetupNotice } from "./components/SetupNotice";
import { StatusFooter } from "./components/StatusFooter";
import { WalletHeader } from "./components/WalletHeader";
import type { ChartPoint } from "./types";
import { shortAddress } from "./utils/format";

const rpcUrls = [
  import.meta.env.VITE_SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com",
  import.meta.env.VITE_SEPOLIA_RPC_URL_2 || "https://sepolia.drpc.org",
  import.meta.env.VITE_SEPOLIA_RPC_URL_3 || "https://rpc.sepolia.org",
].filter((url): url is string => Boolean(url));
const sepolia = defineChain({
  id: 11155111,
  name: "Sepolia",
  nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: rpcUrls } },
  blockExplorers: { default: { name: "Etherscan", url: "https://sepolia.etherscan.io" } },
});
const approvalAbi = parseAbi(["event Approval(address indexed owner, address indexed spender, uint256 value)"]);
const scanChunk = 2_000n;
type ApprovalLog = Log<bigint, number, false, (typeof approvalAbi)[0]>;

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on?: (event: string, callback: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, callback: (...args: unknown[]) => void) => void;
    };
  }
}

const rpcTransport = fallback(
  rpcUrls.map((url) => http(url, { timeout: 8_000 })),
  {
    rank: {
      interval: 30_000,
      sampleCount: 3,
      timeout: 2_000,
      ping: ({ transport }) => transport.request({ method: "eth_chainId" }),
    },
    retryCount: 0,
  },
);
const publicClient = createPublicClient({ chain: sepolia, transport: rpcTransport });
const tokenAddress = import.meta.env.VITE_TOKEN_ADDRESS as Address | undefined;
const mockAppAddress = import.meta.env.VITE_MOCK_APP_ADDRESS as Address | undefined;
const distributorAddress = import.meta.env.VITE_DISTRIBUTOR_ADDRESS as Address | undefined;
const startBlock = BigInt(import.meta.env.VITE_APPROVAL_START_BLOCK || "0");
const hasAddresses = [tokenAddress, mockAppAddress, distributorAddress].every(
  (address) => address && isAddress(address),
);
const configuredToken = tokenAddress && isAddress(tokenAddress) ? getAddress(tokenAddress) : undefined;
const configuredMockApp = mockAppAddress && isAddress(mockAppAddress) ? getAddress(mockAppAddress) : undefined;
const configuredDistributor =
  distributorAddress && isAddress(distributorAddress) ? getAddress(distributorAddress) : undefined;

function readableError(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function App() {
  const [account, setAccount] = useState<Address>();
  const [chainId, setChainId] = useState<number>();
  const [connecting, setConnecting] = useState(false);
  const [distributing, setDistributing] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tokenSymbol, setTokenSymbol] = useState("TOKEN");
  const [tokenDecimals, setTokenDecimals] = useState(18);
  const [chartPoints, setChartPoints] = useState<ChartPoint[]>([]);
  const [approvalTotal, setApprovalTotal] = useState(0n);
  const [approvalCount, setApprovalCount] = useState(0);
  const [blockNumber, setBlockNumber] = useState<bigint>();
  const [devAddress, setDevAddress] = useState<Address>();
  const [marketingAddress, setMarketingAddress] = useState<Address>();
  const [appOwner, setAppOwner] = useState<Address>();
  const [devRatio, setDevRatio] = useState<bigint>();
  const [marketingRatio, setMarketingRatio] = useState<bigint>();
  const [copied, setCopied] = useState("");

  const isDev = Boolean(account && devAddress && account.toLowerCase() === devAddress.toLowerCase());
  const isAppOwner = Boolean(account && appOwner && account.toLowerCase() === appOwner.toLowerCase());
  const onSepolia = chainId === sepolia.id;

  const refresh = useCallback(async () => {
    if (!configuredToken || !configuredMockApp || !configuredDistributor) return;
    setRefreshing(true);
    try {
      const [decimals, symbol, latestBlock] = await Promise.all([
        publicClient.readContract({ address: configuredToken, abi: tokenAbi, functionName: "decimals" }),
        publicClient.readContract({ address: configuredToken, abi: tokenAbi, functionName: "symbol" }),
        publicClient.getBlockNumber(),
      ]);
      if (typeof decimals !== "number" || typeof symbol !== "string") {
        throw new Error("Token contract returned invalid metadata.");
      }
      setTokenDecimals(Number(decimals));
      setTokenSymbol(symbol);
      setBlockNumber(latestBlock);

      const approvals: ApprovalLog[] = [];
      for (let fromBlock = startBlock; fromBlock <= latestBlock; fromBlock += scanChunk + 1n) {
        const toBlock = fromBlock + scanChunk > latestBlock ? latestBlock : fromBlock + scanChunk;
        const logs = await publicClient.getLogs({
          address: configuredToken,
          event: approvalAbi[0],
          args: { spender: configuredMockApp },
          fromBlock,
          toBlock,
        });
        approvals.push(...(logs as ApprovalLog[]));
      }

      approvals.sort((a, b) => {
        if (a.blockNumber !== b.blockNumber) return a.blockNumber < b.blockNumber ? -1 : 1;
        return (a.logIndex ?? 0) - (b.logIndex ?? 0);
      });

      const allowancesByOwner = new Map<string, bigint>();
      let total = 0n;
      const points: ChartPoint[] = [];
      const sampleEvery = Math.max(1, Math.ceil(approvals.length / 120));
      for (let index = 0; index < approvals.length; index += 1) {
        const log = approvals[index];
        const owner = log.args.owner?.toLowerCase();
        const value = log.args.value;
        if (!owner || value === undefined || !log.blockNumber) continue;
        const previous = allowancesByOwner.get(owner) ?? 0n;
        total += value - previous;
        allowancesByOwner.set(owner, value);
        if (index % sampleEvery === 0 || index === approvals.length - 1) {
          points.push({ date: log.blockNumber.toLocaleString(), total, blockNumber: log.blockNumber });
        }
      }
      if (points.length === 0 || points[points.length - 1].blockNumber < latestBlock) {
        points.push({ date: latestBlock.toLocaleString(), total, blockNumber: latestBlock });
      }
      setApprovalTotal(total);
      setApprovalCount(approvals.length);
      setChartPoints(points);
    } catch (error) {
      toast.error("Failed to load approval history", {
        description: readableError(error),
      });
    }

    try {
      const [dev, marketing, devShare, marketingShare] = await Promise.all([
        publicClient.readContract({ address: configuredDistributor, abi: distributorAbi, functionName: "devAddr" }),
        publicClient.readContract({
          address: configuredDistributor,
          abi: distributorAbi,
          functionName: "marketingAddr",
        }),
        publicClient.readContract({ address: configuredDistributor, abi: distributorAbi, functionName: "devBps" }),
        publicClient.readContract({
          address: configuredDistributor,
          abi: distributorAbi,
          functionName: "marketingBps",
        }),
      ]);
      if (
        typeof dev !== "string" ||
        !isAddress(dev) ||
        typeof marketing !== "string" ||
        !isAddress(marketing) ||
        typeof devShare !== "bigint" ||
        typeof marketingShare !== "bigint"
      ) {
        throw new Error("Distributor contract returned invalid configuration.");
      }
      setDevAddress(getAddress(dev));
      setMarketingAddress(getAddress(marketing));
      setDevRatio(devShare);
      setMarketingRatio(marketingShare);
    } catch (error) {
      toast.error("Failed to load Distributor settings", {
        description: readableError(error),
      });
    }

    try {
      const owner = await publicClient.readContract({
        address: configuredMockApp,
        abi: appAbi,
        functionName: "owner",
      });
      if (typeof owner !== "string" || !isAddress(owner)) {
        throw new Error("App contract returned an invalid owner address.");
      }
      setAppOwner(getAddress(owner));
    } catch (error) {
      toast.error("Failed to load App owner", {
        description: readableError(error),
      });
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!window.ethereum) return;
    const handleAccounts = (accounts: unknown) =>
      setAccount(Array.isArray(accounts) ? (accounts[0] as Address) : undefined);
    const handleChain = (chain: unknown) => setChainId(Number(chain));
    void window.ethereum
      .request({ method: "eth_accounts" })
      .then(handleAccounts)
      .catch(() => undefined);
    void window.ethereum
      .request({ method: "eth_chainId" })
      .then(handleChain)
      .catch(() => undefined);
    window.ethereum.on?.("accountsChanged", handleAccounts);
    window.ethereum.on?.("chainChanged", handleChain);
    return () => {
      window.ethereum?.removeListener?.("accountsChanged", handleAccounts);
      window.ethereum?.removeListener?.("chainChanged", handleChain);
    };
  }, []);

  async function connectWallet() {
    if (!window.ethereum) {
      toast.error("Wallet not found", {
        description: "Install MetaMask or another injected EIP-1193 wallet.",
      });
      return;
    }
    setConnecting(true);
    try {
      const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as Address[];
      if (!accounts.length) throw new Error("Wallet did not return an account.");
      setAccount(getAddress(accounts[0]));
      const currentChainId = Number(await window.ethereum.request({ method: "eth_chainId" }));
      if (currentChainId !== sepolia.id) {
        try {
          await window.ethereum.request({
            method: "wallet_switchEthereumChain",
            params: [{ chainId: "0xaa36a7" }],
          });
        } catch (error) {
          throw new Error(`Switch your wallet to Sepolia to continue. ${readableError(error)}`);
        }
      }
      setChainId(sepolia.id);
    } catch (error) {
      toast.error("Wallet connection failed", {
        description: readableError(error),
      });
    } finally {
      setConnecting(false);
    }
  }

  async function distribute() {
    if (!account || !configuredDistributor || !window.ethereum || !isDev || !onSepolia) return;
    setDistributing(true);
    try {
      const walletClient = createWalletClient({ account, chain: sepolia, transport: custom(window.ethereum) });
      const hash = await walletClient.writeContract({
        address: configuredDistributor,
        abi: distributorAbi,
        functionName: "distribute",
        args: [[configuredToken]],
      });
      await publicClient.waitForTransactionReceipt({ hash });
      await refresh();
    } catch (error) {
      toast.error("Distribution failed", {
        description: readableError(error),
      });
    } finally {
      setDistributing(false);
    }
  }

  async function execute() {
    if (!account || !configuredMockApp || !window.ethereum || !isAppOwner || !onSepolia) return;
    const targetInput = window.prompt("Enter the target contract address:");
    if (targetInput === null) return;
    const target = targetInput.trim();
    if (!isAddress(target)) {
      toast.error("Invalid target address", {
        description: "Enter a valid EVM address.",
      });
      return;
    }

    const dataInput = window.prompt("Enter the target calldata as 0x-prefixed hex:");
    if (dataInput === null) return;
    const data = dataInput.trim();
    if (!isHex(data)) {
      toast.error("Invalid calldata", {
        description: "Enter valid 0x-prefixed hexadecimal calldata.",
      });
      return;
    }

    setExecuting(true);
    try {
      const walletClient = createWalletClient({ account, chain: sepolia, transport: custom(window.ethereum) });
      const hash = await walletClient.writeContract({
        address: configuredMockApp,
        abi: appAbi,
        functionName: "withdraw",
        args: [getAddress(target), data],
      });
      await publicClient.waitForTransactionReceipt({ hash });
      toast.success("Execute transaction confirmed");
      await refresh();
    } catch (error) {
      toast.error("Execute transaction failed", {
        description: readableError(error),
      });
    } finally {
      setExecuting(false);
    }
  }

  async function copyAddress(address: string) {
    await navigator.clipboard.writeText(address);
    setCopied(address);
    window.setTimeout(() => setCopied(""), 1500);
  }

  return (
    <div className="min-h-screen">
      <WalletHeader account={account} onSepolia={onSepolia} connecting={connecting} onConnect={connectWallet} />
      <main className="mx-auto max-w-[1440px] px-5 pb-16 pt-10 sm:px-8 sm:pt-14">
        <DashboardHeading refreshing={refreshing} disabled={!hasAddresses} onRefresh={() => void refresh()} />
        {hasAddresses === false && <SetupNotice />}
        <section className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
          <ApprovalChart
            total={approvalTotal}
            tokenSymbol={tokenSymbol}
            tokenDecimals={tokenDecimals}
            points={chartPoints}
            approvalCount={approvalCount}
            blockNumber={blockNumber}
            refreshing={refreshing}
          />
          <DistributorPanel
            devAddress={devAddress}
            marketingAddress={marketingAddress}
            devRatio={devRatio}
            marketingRatio={marketingRatio}
            copied={copied}
            onCopy={copyAddress}
            isAppOwner={isAppOwner}
            canExecute={Boolean(account && onSepolia && isAppOwner && configuredMockApp)}
            executing={executing}
            onExecute={() => void execute()}
            isDev={isDev}
            canDistribute={Boolean(account && onSepolia && isDev && configuredDistributor)}
            distributing={distributing}
            onDistribute={() => void distribute()}
          />
        </section>

        <section className="mt-4 grid gap-4 sm:grid-cols-3">
          <MetricCard
            icon={<ShieldCheck size={16} />}
            label="Approval spender"
            value={shortAddress(configuredMockApp)}
            detail={configuredMockApp ?? "Configure MockApp address"}
            address={configuredMockApp}
            copied={copied}
            onCopy={copyAddress}
          />
          <MetricCard
            icon={<Coins size={16} />}
            label="Token contract"
            value={shortAddress(configuredToken)}
            detail={`${tokenSymbol} · ${tokenDecimals} decimals`}
            address={configuredToken}
            copied={copied}
            onCopy={copyAddress}
          />
          <MetricCard
            icon={<Activity size={16} />}
            label="Distributor contract"
            value={shortAddress(configuredDistributor)}
            detail="Sepolia deployment"
            address={configuredDistributor}
            copied={copied}
            onCopy={copyAddress}
          />
        </section>
        <StatusFooter />
      </main>
    </div>
  );
}

export default App;

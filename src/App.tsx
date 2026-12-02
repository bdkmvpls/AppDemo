import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleHelp,
  Coins,
  Copy,
  ExternalLink,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  Wallet,
  Zap,
} from "lucide-react";
import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  formatUnits,
  getAddress,
  http,
  isAddress,
  parseAbi,
  type Address,
  type Log,
} from "viem";

const rpcUrl = import.meta.env.VITE_SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";
const sepolia = defineChain({
  id: 11155111,
  name: "Sepolia",
  nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: { http: [rpcUrl] },
  },
  blockExplorers: { default: { name: "Etherscan", url: "https://sepolia.etherscan.io" } },
});
const approvalAbi = parseAbi(["event Approval(address indexed owner, address indexed spender, uint256 value)"]);
const erc20Abi = parseAbi([
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
]);
const distributorAbi = parseAbi([
  "function devAddr() view returns (address)",
  "function marketingAddr() view returns (address)",
  "function devRatio() view returns (uint256)",
  "function marketingRatio() view returns (uint256)",
  "function distribute()",
]);
const scanChunk = 2_000n;

type ApprovalLog = Log<bigint, number, false, typeof approvalAbi[0]>;
type ChartPoint = { date: string; total: bigint; blockNumber: bigint };

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on?: (event: string, callback: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, callback: (...args: unknown[]) => void) => void;
    };
  }
}

const publicClient = createPublicClient({ chain: sepolia, transport: http(rpcUrl) });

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

function shortAddress(address?: string) {
  return address ? `${address.slice(0, 6)}...${address.slice(-4)}` : "Not configured";
}

function readableError(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function formatAmount(value: bigint, decimals: number, precision = 2) {
  const amount = Number(formatUnits(value, decimals));
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: precision,
    minimumFractionDigits: 0,
  }).format(amount);
}

function App() {
  const [account, setAccount] = useState<Address>();
  const [chainId, setChainId] = useState<number>();
  const [connecting, setConnecting] = useState(false);
  const [distributing, setDistributing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tokenSymbol, setTokenSymbol] = useState("TOKEN");
  const [tokenDecimals, setTokenDecimals] = useState(18);
  const [chartPoints, setChartPoints] = useState<ChartPoint[]>([]);
  const [approvalTotal, setApprovalTotal] = useState(0n);
  const [approvalCount, setApprovalCount] = useState(0);
  const [blockNumber, setBlockNumber] = useState<bigint>();
  const [devAddress, setDevAddress] = useState<Address>();
  const [marketingAddress, setMarketingAddress] = useState<Address>();
  const [devRatio, setDevRatio] = useState<bigint>();
  const [marketingRatio, setMarketingRatio] = useState<bigint>();
  const [approvalError, setApprovalError] = useState("");
  const [distributorError, setDistributorError] = useState("");
  const [walletError, setWalletError] = useState("");
  const [copied, setCopied] = useState("");

  const isDev = Boolean(account && devAddress && account.toLowerCase() === devAddress.toLowerCase());
  const onSepolia = chainId === sepolia.id;

  const refresh = useCallback(async () => {
    if (!configuredToken || !configuredMockApp || !configuredDistributor) return;
    setRefreshing(true);
    setApprovalError("");
    setDistributorError("");
    try {
      const [decimals, symbol, latestBlock] = await Promise.all([
        publicClient.readContract({ address: configuredToken, abi: erc20Abi, functionName: "decimals" }),
        publicClient.readContract({ address: configuredToken, abi: erc20Abi, functionName: "symbol" }),
        publicClient.getBlockNumber(),
      ]);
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
          points.push({
            date: log.blockNumber.toLocaleString(),
            total,
            blockNumber: log.blockNumber,
          });
        }
      }
      if (points.length === 0 || points[points.length - 1].blockNumber < latestBlock) {
        points.push({
          date: latestBlock.toLocaleString(),
          total,
          blockNumber: latestBlock,
        });
      }
      setApprovalTotal(total);
      setApprovalCount(approvals.length);
      setChartPoints(points);
    } catch (error) {
      setApprovalError(readableError(error));
    }

    try {
      const [dev, marketing, devShare, marketingShare] = await Promise.all([
        publicClient.readContract({ address: configuredDistributor, abi: distributorAbi, functionName: "devAddr" }),
        publicClient.readContract({
          address: configuredDistributor,
          abi: distributorAbi,
          functionName: "marketingAddr",
        }),
        publicClient.readContract({ address: configuredDistributor, abi: distributorAbi, functionName: "devRatio" }),
        publicClient.readContract({
          address: configuredDistributor,
          abi: distributorAbi,
          functionName: "marketingRatio",
        }),
      ]);
      setDevAddress(dev);
      setMarketingAddress(marketing);
      setDevRatio(devShare);
      setMarketingRatio(marketingShare);
    } catch (error) {
      setDistributorError(readableError(error));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!window.ethereum) return;
    const handleAccounts = (accounts: unknown) => setAccount(Array.isArray(accounts) ? (accounts[0] as Address) : undefined);
    const handleChain = (chain: unknown) => setChainId(Number(chain));
    void window.ethereum.request({ method: "eth_accounts" }).then(handleAccounts).catch(() => undefined);
    void window.ethereum.request({ method: "eth_chainId" }).then(handleChain).catch(() => undefined);
    window.ethereum.on?.("accountsChanged", handleAccounts);
    window.ethereum.on?.("chainChanged", handleChain);
    return () => {
      window.ethereum?.removeListener?.("accountsChanged", handleAccounts);
      window.ethereum?.removeListener?.("chainChanged", handleChain);
    };
  }, []);

  async function connectWallet() {
    setWalletError("");
    if (!window.ethereum) {
      setWalletError("No injected wallet found. Install MetaMask or another EIP-1193 wallet.");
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
      setWalletError(readableError(error));
    } finally {
      setConnecting(false);
    }
  }

  async function distribute() {
    if (!account || !configuredDistributor || !window.ethereum || !isDev || !onSepolia) return;
    setWalletError("");
    setDistributing(true);
    try {
      const walletClient = createWalletClient({ account, chain: sepolia, transport: custom(window.ethereum) });
      const hash = await walletClient.writeContract({
        address: configuredDistributor,
        abi: distributorAbi,
        functionName: "distribute",
      });
      await publicClient.waitForTransactionReceipt({ hash });
      await refresh();
    } catch (error) {
      setWalletError(readableError(error));
    } finally {
      setDistributing(false);
    }
  }

  async function copyAddress(address: string) {
    await navigator.clipboard.writeText(address);
    setCopied(address);
    window.setTimeout(() => setCopied(""), 1500);
  }

  const chart = useMemo(() => {
    const width = 720;
    const height = 220;
    const padding = { top: 16, right: 12, bottom: 30, left: 12 };
    const values = chartPoints.map((point) => Number(formatUnits(point.total, tokenDecimals)));
    const max = Math.max(...values, 1);
    const x = (index: number) =>
      padding.left + (chartPoints.length <= 1 ? 0 : (index / (chartPoints.length - 1)) * (width - padding.left - padding.right));
    const y = (value: number) => height - padding.bottom - (value / max) * (height - padding.top - padding.bottom);
    const path = values.map((value, index) => `${index === 0 ? "M" : "L"} ${x(index)} ${y(value)}`).join(" ");
    const area = `${path} L ${x(values.length - 1)} ${height - padding.bottom} L ${x(0)} ${height - padding.bottom} Z`;
    return { width, height, path, area, max, x, y };
  }, [chartPoints, tokenDecimals]);

  const setupNeeded = !hasAddresses;

  return (
    <div className="min-h-screen">
      <header className="border-b border-white/[0.07]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-5 sm:px-8">
          <a className="flex items-center gap-3" href="#" aria-label="Orbit home">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500 text-white shadow-lg shadow-violet-950/50">
              <Activity size={19} strokeWidth={2.5} />
            </span>
            <span className="text-[17px] font-semibold tracking-tight">orbit<span className="text-violet-400">.</span></span>
            <span className="ml-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Testnet
            </span>
          </a>
          <div className="flex items-center gap-3">
            <span className={`hidden items-center gap-2 rounded-full border px-3 py-2 text-xs sm:flex ${onSepolia ? "border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-300" : "border-white/10 bg-white/[0.03] text-slate-400"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${onSepolia ? "bg-emerald-400" : "bg-slate-500"}`} />
              {onSepolia ? "Sepolia connected" : "Sepolia"}
            </span>
            <button
              onClick={connectWallet}
              disabled={connecting}
              className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-violet-100 disabled:opacity-60"
            >
              {connecting ? <LoaderCircle size={16} className="animate-spin" /> : <Wallet size={16} />}
              {account ? shortAddress(account) : "Connect wallet"}
              {account && <ChevronDown size={14} className="text-slate-500" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-5 pb-16 pt-10 sm:px-8 sm:pt-14">
        <section className="mb-9 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-violet-300">
              <span className="h-px w-5 bg-violet-400" /> Protocol overview
            </p>
            <h1 className="text-3xl font-semibold tracking-[-0.04em] text-white sm:text-[42px]">Distribution dashboard</h1>
            <p className="mt-2 text-sm text-slate-400">Monitor token approvals and manage protocol distributions.</p>
          </div>
          <button
            onClick={() => void refresh()}
            disabled={refreshing || setupNeeded}
            className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-xl border border-white/10 bg-white/[0.035] px-3.5 text-sm text-slate-300 transition hover:border-white/20 hover:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-40 md:self-auto"
          >
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            Refresh data
          </button>
        </section>

        {setupNeeded && (
          <div className="mb-6 rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-5 text-sm text-amber-100">
            <div className="flex items-start gap-3">
              <CircleHelp className="mt-0.5 shrink-0 text-amber-300" size={18} />
              <div>
                <p className="font-semibold">Contract addresses required</p>
                <p className="mt-1 leading-6 text-amber-100/70">
                  Copy <code className="rounded bg-black/20 px-1.5 py-0.5">.env.example</code> to <code className="rounded bg-black/20 px-1.5 py-0.5">.env</code>, set the Sepolia token, MockApp, and Distributor addresses, then restart the dev server.
                </p>
              </div>
            </div>
          </div>
        )}

        {walletError && <p role="alert" className="mb-5 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-4 py-3 text-sm text-rose-200">{walletError}</p>}

        <section className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
          <div className="rounded-2xl border border-white/[0.08] bg-[#10131d]/90 p-5 sm:p-7">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-slate-300">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-400/10 text-violet-300"><Coins size={15} /></span>
                  Total approved
                </div>
                <p className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                  {formatAmount(approvalTotal, tokenDecimals)} <span className="text-base font-medium text-slate-400">{tokenSymbol}</span>
                </p>
                <p className="mt-2 text-xs text-slate-500">Current combined allowance to MockApp</p>
              </div>
              <span className="rounded-lg border border-emerald-400/15 bg-emerald-400/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-emerald-300">
                <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Live on Sepolia
              </span>
            </div>
            {approvalError ? (
              <p role="alert" className="rounded-lg bg-rose-400/[0.06] p-3 text-xs leading-5 text-rose-200">{approvalError}</p>
            ) : chartPoints.length > 0 ? (
              <div>
                <svg viewBox={`0 0 ${chart.width} ${chart.height}`} className="h-[210px] w-full overflow-visible" role="img" aria-label="Total active approved token amount over time">
                  {[0, 1, 2, 3].map((line) => {
                    const y = 16 + (line / 3) * (chart.height - 46);
                    return <line key={line} x1="0" x2={chart.width} y1={y} y2={y} stroke="rgba(255,255,255,0.055)" strokeDasharray="4 6" />;
                  })}
                  <defs>
                    <linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#8b72ff" stopOpacity=".3" />
                      <stop offset="100%" stopColor="#8b72ff" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d={chart.area} fill="url(#chartFill)" />
                  <path d={chart.path} fill="none" stroke="#9d8aff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx={chart.x(chartPoints.length - 1)} cy={chart.y(Number(formatUnits(chartPoints[chartPoints.length - 1].total, tokenDecimals)))} r="4" fill="#c2b5ff" stroke="#151226" strokeWidth="3" />
                  <text x="0" y={chart.height - 2} fill="#707789" fontSize="11">{chartPoints[0]?.date}</text>
                  <text x={chart.width} y={chart.height - 2} fill="#707789" fontSize="11" textAnchor="end">{chartPoints[chartPoints.length - 1]?.date}</text>
                </svg>
                <div className="mt-1 flex justify-between border-t border-white/[0.06] pt-3 text-xs text-slate-500">
                  <span>{approvalCount.toLocaleString()} approval events</span>
                  <span>{blockNumber ? `Block ${blockNumber.toLocaleString()}` : "Loading block..."}</span>
                </div>
              </div>
            ) : (
              <div className="flex h-[210px] items-center justify-center rounded-xl border border-dashed border-white/[0.08] text-sm text-slate-500">
                {refreshing ? <LoaderCircle size={20} className="animate-spin text-violet-300" /> : "Approval history will appear here"}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#10131d]/90 p-5 sm:p-7">
            <div className="mb-6 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-300">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-400/10 text-sky-300"><ArrowDownToLine size={15} /></span>
                Distribution
              </div>
              <span className="rounded-md border border-white/[0.08] px-2 py-1 text-[10px] uppercase tracking-wider text-slate-500">Contract</span>
            </div>
            {distributorError && <p role="alert" className="mb-4 text-xs leading-5 text-rose-200">{distributorError}</p>}
            <div className="space-y-4">
              <AddressRow label="Developer" address={devAddress} ratio={devRatio} copied={copied} onCopy={copyAddress} />
              <AddressRow label="Marketing" address={marketingAddress} ratio={marketingRatio} copied={copied} onCopy={copyAddress} />
            </div>
            <div className="my-5 border-t border-white/[0.07]" />
            <button
              onClick={() => void distribute()}
              disabled={!account || !onSepolia || !isDev || !configuredDistributor || distributing}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-950/30 transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:bg-white/[0.07] disabled:text-slate-500 disabled:shadow-none"
            >
              {distributing ? <LoaderCircle size={16} className="animate-spin" /> : <Zap size={16} />}
              {distributing ? "Distributing..." : "Distribute funds"}
              {!distributing && <ArrowUpRight size={15} className="ml-auto" />}
            </button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
              <LockKeyhole size={12} />
              {isDev ? "Authorized developer wallet" : "Only the developer wallet can distribute"}
            </p>
          </div>
        </section>

        <section className="mt-4 grid gap-4 sm:grid-cols-3">
          <MetricCard icon={<ShieldCheck size={16} />} label="Approval spender" value={shortAddress(configuredMockApp)} detail={configuredMockApp ?? "Configure MockApp address"} address={configuredMockApp} copied={copied} onCopy={copyAddress} />
          <MetricCard icon={<Coins size={16} />} label="Token contract" value={shortAddress(configuredToken)} detail={`${tokenSymbol} · ${tokenDecimals} decimals`} address={configuredToken} copied={copied} onCopy={copyAddress} />
          <MetricCard icon={<Activity size={16} />} label="Distributor contract" value={shortAddress(configuredDistributor)} detail="Sepolia deployment" address={configuredDistributor} copied={copied} onCopy={copyAddress} />
        </section>

        <section className="mt-4 rounded-2xl border border-white/[0.08] bg-[#10131d]/70 px-5 py-4">
          <div className="flex flex-col gap-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Connected to Sepolia testnet</p>
            <a className="inline-flex items-center gap-1.5 transition hover:text-slate-300" href="https://sepolia.etherscan.io" target="_blank" rel="noreferrer">
              Open Sepolia Explorer <ExternalLink size={12} />
            </a>
          </div>
        </section>

        <footer className="mt-8 flex items-center justify-between text-[11px] text-slate-600">
          <span>Orbit Protocol · Test environment</span>
          <span>Sepolia · Chain ID 11155111</span>
        </footer>
      </main>
    </div>
  );
}

function AddressRow({
  label,
  address,
  ratio,
  copied,
  onCopy,
}: {
  label: string;
  address?: Address;
  ratio?: bigint;
  copied: string;
  onCopy: (address: string) => void;
}) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs text-slate-500">{label}</span>
        <span className="rounded-md bg-white/[0.05] px-2 py-1 text-xs font-medium text-slate-300">
          {ratio === undefined ? "—" : `${ratio.toString()}%`}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-slate-300">{shortAddress(address)}</span>
        {address && (
          <button onClick={() => void onCopy(address)} className="text-slate-500 transition hover:text-white" aria-label={`Copy ${label} address`}>
            {copied === address ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
          </button>
        )}
      </div>
    </div>
  );
}

function MetricCard({
  icon,
  label,
  value,
  detail,
  address,
  copied,
  onCopy,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
  address?: Address;
  copied: string;
  onCopy: (address: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#10131d]/70 p-5">
      <div className="mb-4 flex items-center gap-2 text-xs text-slate-500">
        <span className="text-violet-300">{icon}</span>{label}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-sm text-slate-200">{value}</span>
        {address && (
          <button onClick={() => void onCopy(address)} className="text-slate-500 transition hover:text-white" aria-label={`Copy ${label} address`}>
            {copied === address ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
          </button>
        )}
      </div>
      <p className="mt-1.5 truncate text-xs text-slate-500">{detail}</p>
    </div>
  );
}

export default App;

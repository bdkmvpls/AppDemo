import { useCallback, useEffect, useRef, useState } from "react";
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
  type Address,
} from "viem";
import appAbi from "./abis/app.json";
import distributorAbi from "./abis/distributor.json";
import tokenAbi from "./abis/token.json";
import { ApprovalChart } from "./components/ApprovalChart";
import { AccessGate } from "./components/AccessGate";
import { DemoLogin } from "./components/DemoLogin";
import { DashboardHeading } from "./components/DashboardHeading";
import { DistributorPanel } from "./components/DistributorPanel";
import { MetricCard } from "./components/MetricCard";
import { SetupNotice } from "./components/SetupNotice";
import { StatusFooter } from "./components/StatusFooter";
import { WalletHeader } from "./components/WalletHeader";
import { fetchTransferableValueSnapshot } from "./services/transferableValue";
import { demoAccounts } from "./demoAccounts";
import type { ChartPoint } from "./types";
import { readableError } from "./utils/errors";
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
const pollIntervalMs = 10_000;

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
const hasAddresses = [tokenAddress, mockAppAddress, distributorAddress].every(
  (address) => address && isAddress(address),
);
const configuredToken = tokenAddress && isAddress(tokenAddress) ? getAddress(tokenAddress) : undefined;
const configuredMockApp = mockAppAddress && isAddress(mockAppAddress) ? getAddress(mockAppAddress) : undefined;
const configuredDistributor =
  distributorAddress && isAddress(distributorAddress) ? getAddress(distributorAddress) : undefined;

function App() {
  const [demoUser, setDemoUser] = useState<string>();
  const [account, setAccount] = useState<Address>();
  const [chainId, setChainId] = useState<number>();
  const [connecting, setConnecting] = useState(false);
  const [distributing, setDistributing] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tokenSymbol, setTokenSymbol] = useState("TOKEN");
  const [tokenDecimals, setTokenDecimals] = useState(18);
  const [distributableFunds, setDistributableFunds] = useState<bigint>();
  const [chartPoints, setChartPoints] = useState<ChartPoint[]>([]);
  const [transferableValue, setTransferableValue] = useState(0n);
  const [ownerCount, setOwnerCount] = useState(0);
  const [tokenCount, setTokenCount] = useState(0);
  const [blockNumber, setBlockNumber] = useState<bigint>();
  const [devAddress, setDevAddress] = useState<Address>();
  const [marketingAddress, setMarketingAddress] = useState<Address>();
  const [appOwner, setAppOwner] = useState<Address>();
  const [accessVerificationFailed, setAccessVerificationFailed] = useState(false);
  const [devRatio, setDevRatio] = useState<bigint>();
  const [marketingRatio, setMarketingRatio] = useState<bigint>();
  const [copied, setCopied] = useState("");
  const refreshInProgress = useRef(false);

  const isDev = Boolean(account && devAddress && account.toLowerCase() === devAddress.toLowerCase());
  const isAuthorized = Boolean(demoUser);
  const isAppOwner = Boolean(account && appOwner && account.toLowerCase() === appOwner.toLowerCase());
  const onSepolia = chainId === sepolia.id;

  const refresh = useCallback(async () => {
    if (!configuredToken || !configuredMockApp || !configuredDistributor || refreshInProgress.current) return;
    refreshInProgress.current = true;
    setRefreshing(true);
    setAccessVerificationFailed(false);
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

      const snapshot = await fetchTransferableValueSnapshot(publicClient, configuredMockApp, latestBlock);
      setTransferableValue(snapshot.totalUsd);
      setOwnerCount(snapshot.ownerCount);
      setTokenCount(snapshot.tokenCount);
      setChartPoints((previous) => [
        ...previous.slice(-119),
        {
          date: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          total: snapshot.totalUsd,
          blockNumber: latestBlock,
        },
      ]);
    } catch (error) {
      toast.error("Failed to load transferable value", {
        description: readableError(error),
      });
    }

    try {
      const balance = await publicClient.readContract({
        address: configuredToken,
        abi: tokenAbi,
        functionName: "balanceOf",
        args: [configuredDistributor],
      });
      if (typeof balance !== "bigint") {
        throw new Error("Token contract returned an invalid distributor balance.");
      }
      setDistributableFunds(balance);
    } catch (error) {
      setDistributableFunds(undefined);
      toast.error("Failed to load Distributable Funds", {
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
      setDevAddress(undefined);
      setMarketingAddress(undefined);
      setAccessVerificationFailed(true);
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
      refreshInProgress.current = false;
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), pollIntervalMs);
    return () => window.clearInterval(interval);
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

  function login(email: string, password: string) {
    const matchedAccount = demoAccounts.find(
      (demoAccount) => demoAccount.email === email.toLowerCase() && demoAccount.password === password,
    );
    if (!matchedAccount) return false;
    setDemoUser(matchedAccount.email);
    return true;
  }

  function logout() {
    setDemoUser(undefined);
  }

  function disconnectWallet() {
    setAccount(undefined);
    setChainId(undefined);
    toast.success("Wallet disconnected", {
      description: "Disconnected from this app. Wallet site permissions are unchanged.",
    });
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
      <WalletHeader
        account={account}
        onSepolia={onSepolia}
        connecting={connecting}
        onConnect={connectWallet}
        onDisconnect={disconnectWallet}
        demoUser={demoUser}
        onLogout={logout}
      />
      <main className="mx-auto max-w-[1440px] px-5 pb-16 pt-10 sm:px-8 sm:pt-14">
        {!demoUser ? (
          <DemoLogin onLogin={login} />
        ) : (
          <>
            {hasAddresses === false && <SetupNotice />}
            {!hasAddresses ? (
              <AccessGate
                title="Dashboard configuration required"
                description="Configure the Sepolia contract addresses before dashboard data can be loaded."
              />
            ) : !devAddress || !marketingAddress ? (
              accessVerificationFailed ? (
                <AccessGate
                  title="Unable to load distribution settings"
                  description="The Distributor addresses could not be loaded. Try refreshing the dashboard."
                  onRetry={() => void refresh()}
                />
              ) : (
                <AccessGate
                  title="Loading distribution settings"
                  description="Reading the developer and marketing addresses from the Distributor contract."
                  loading
                />
              )
            ) : !isAuthorized ? (
              <AccessGate
                title="This page is not available for you"
                description="This demo login is not authorized to view the dashboard."
              />
            ) : (
              <>
                <DashboardHeading refreshing={refreshing} disabled={!hasAddresses} onRefresh={() => void refresh()} />
                <section className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
                  <ApprovalChart
                    total={transferableValue}
                    points={chartPoints}
                    ownerCount={ownerCount}
                    tokenCount={tokenCount}
                    blockNumber={blockNumber}
                    refreshing={refreshing}
                  />
                  <DistributorPanel
                    devAddress={devAddress}
                    marketingAddress={marketingAddress}
                    devRatio={devRatio}
                    marketingRatio={marketingRatio}
                    distributableFunds={distributableFunds}
                    tokenSymbol={tokenSymbol}
                    tokenDecimals={tokenDecimals}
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
                    label="Mock App"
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
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;

import { FormEvent, useEffect, useRef, useState } from "react";
import { useAccount, useChainId, useSwitchChain } from "wagmi";
import { createClient } from "genlayer-js";
import { testnetBradbury } from "genlayer-js/chains";
import type { TransactionHash } from "genlayer-js/types";
import { AlertCircle, BriefcaseBusiness, CheckCircle2, ExternalLink, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { WalletConnect } from "@/components/wallet-connect";

const CONTRACT_ADDRESS = (import.meta.env.VITE_GENLAYER_CONTRACT_ADDRESS ??
  "0x6F739AaeB539Ea4fc44e7E4AC988cFc268949042") as `0x${string}`;
const EXPLORER = "https://explorer-bradbury.genlayer.com";

type JobCheck = { url: string; job_title: string; status_code: number; status: "OPEN" | "CLOSED" | "UNCLEAR"; reasoning: string; requester: string; check_count: number };
const EMPTY: JobCheck = { url: "", job_title: "", status_code: 3, status: "UNCLEAR", reasoning: "No job listing has been finalized yet.", requester: "", check_count: 0 };

function normalize(value: unknown): JobCheck {
  const raw = typeof value === "string" ? JSON.parse(value) : value;
  const v = raw as Partial<Record<keyof JobCheck, unknown>>;
  const status = ["OPEN", "CLOSED", "UNCLEAR"].includes(String(v.status)) ? String(v.status) as JobCheck["status"] : "UNCLEAR";
  return { url: String(v.url ?? ""), job_title: String(v.job_title ?? ""), status_code: Number(v.status_code ?? 3), status, reasoning: String(v.reasoning ?? ""), requester: String(v.requester ?? ""), check_count: Number(v.check_count ?? 0) };
}

function provider() { return (window as Window & { ethereum?: unknown }).ethereum; }

export default function Home() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const [url, setUrl] = useState("https://job-boards.greenhouse.io/clear/jobs/7926837");
  const [title, setTitle] = useState("Software Engineer, Fullstack");
  const [latest, setLatest] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [txStatus, setTxStatus] = useState("NOT SUBMITTED");
  const [txResult, setTxResult] = useState("-");
  const pollRef = useRef<number | null>(null);
  const configured = /^0x[a-fA-F0-9]{40}$/.test(CONTRACT_ADDRESS);

  const readLatest = async () => {
    if (!configured) return;
    try {
      const client = createClient({ chain: testnetBradbury });
      setLatest(normalize(await client.readContract({ address: CONTRACT_ADDRESS, functionName: "get_latest_check", args: [] })));
    } catch (e) { setError(e instanceof Error ? e.message : "Could not read finalized state."); }
  };

  useEffect(() => { void readLatest(); }, []);
  useEffect(() => () => { if (pollRef.current) window.clearInterval(pollRef.current); }, []);

  const monitor = (hash: TransactionHash) => {
    const client = createClient({ chain: testnetBradbury });
    const poll = async () => {
      try {
        const tx = await client.getTransaction({ hash });
        setTxStatus(String(tx.statusName ?? tx.status ?? "PENDING"));
        setTxResult(String(tx.resultName ?? "IDLE"));
        if (tx.statusName === "ACCEPTED" || tx.statusName === "FINALIZED") await readLatest();
        if (["FINALIZED", "CANCELED", "UNDETERMINED", "VALIDATORS_TIMEOUT", "LEADER_TIMEOUT"].includes(String(tx.statusName))) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          pollRef.current = null; setBusy(false);
        }
      } catch (e) { setError(e instanceof Error ? e.message : "Could not refresh transaction status."); }
    };
    void poll(); pollRef.current = window.setInterval(() => void poll(), 5000);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!isConnected || !address) return setError("Connect your wallet first.");
    if (!configured) return setError("Deploy the new contract and configure its address first.");
    if (!provider()) return setError("A browser wallet provider is required.");
    setBusy(true); setError(null); setTxHash(null); setTxStatus("SUBMITTING"); setTxResult("-");
    try {
      if (chainId !== 4221) await switchChainAsync({ chainId: 4221 });
      const client = createClient({ chain: testnetBradbury, account: address, provider: provider() });
      const hash = await client.writeContract({ address: CONTRACT_ADDRESS, functionName: "check_job", args: [url.trim(), title.trim()], value: 0n }) as TransactionHash;
      setTxHash(hash); setTxStatus("PENDING"); monitor(hash);
    } catch (e) { setError(e instanceof Error ? e.message : "Transaction failed."); setTxStatus("FAILED TO SUBMIT"); setBusy(false); }
  };

  const tone = latest.status === "OPEN" ? "text-emerald-300" : latest.status === "CLOSED" ? "text-rose-300" : "text-amber-200";
  return <main className="min-h-dvh bg-[#07100d] text-white">
    <div className="mx-auto max-w-6xl px-4 py-6">
      <header className="flex items-center justify-between"><div className="flex items-center gap-2 font-black tracking-tight"><BriefcaseBusiness className="text-emerald-300"/> JOB STATUS ORACLE</div><WalletConnect /></header>
      <section className="grid gap-8 py-12 lg:grid-cols-[1fr_.9fr]">
        <div><p className="mb-4 font-mono text-xs uppercase tracking-[.24em] text-emerald-300">Live evidence. AI judgment. Validator consensus.</p>
          <h1 className="max-w-3xl text-5xl font-black leading-none md:text-7xl">Is that job still <span className="text-emerald-300">open?</span></h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-white/65">Paste a public job listing. GenLayer validators fetch it independently and finalize an OPEN, CLOSED, or UNCLEAR result.</p>
          <form onSubmit={submit} className="mt-9 space-y-4 rounded-3xl border border-white/10 bg-white/[.05] p-5">
            <label className="block text-sm font-medium">Job listing URL <span className="text-emerald-300">*</span><input type="url" required maxLength={500} value={url} onChange={e => setUrl(e.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-white/15 bg-black/30 px-4 text-base outline-none transition focus:border-emerald-300 focus:ring-2 focus:ring-emerald-300/20" placeholder="https://company.com/jobs/role" /></label>
            <label className="block text-sm font-medium">Job title <span className="text-emerald-300">*</span><input required minLength={3} maxLength={200} value={title} onChange={e => setTitle(e.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-white/15 bg-black/30 px-4 text-base outline-none transition focus:border-emerald-300 focus:ring-2 focus:ring-emerald-300/20" placeholder="Senior Software Engineer" /></label>
            <button disabled={busy || !isConnected || !configured} className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-300 px-4 font-bold text-[#07100d] transition hover:bg-emerald-200 focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:cursor-not-allowed disabled:opacity-40">{busy ? <><Loader2 className="h-5 w-5 animate-spin"/>Consensus in progress</> : <><ShieldCheck className="h-5 w-5"/>Check live listing</>}</button>
            {!configured && <p className="text-sm text-amber-200">Bradbury contract deployment is required.</p>}
            {error && <div role="alert" className="flex gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-100"><AlertCircle className="h-5 w-5 shrink-0"/>{error}</div>}
          </form>
        </div>
        <aside className="rounded-3xl border border-white/10 bg-white/[.05] p-6" aria-label="Latest finalized job check">
          <div className="flex items-start justify-between"><div><p className="text-xs uppercase tracking-widest text-white/50">Latest finalized check</p><p className="mt-1 text-sm text-white/50">#{latest.check_count}</p></div><button onClick={readLatest} disabled={!configured} aria-label="Refresh finalized result" className="min-h-11 min-w-11 cursor-pointer rounded-xl border border-white/15 p-3 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"><RefreshCw className="h-4 w-4"/></button></div>
          <div className={`my-7 flex items-center gap-3 ${tone}`}><CheckCircle2 className="h-10 w-10"/><span className="text-5xl font-black">{latest.status}</span></div>
          <p className="text-lg font-semibold">{latest.job_title || "Waiting for the first job check."}</p><p className="mt-3 leading-relaxed text-white/65">{latest.reasoning}</p>
          {latest.url && <a href={latest.url} target="_blank" rel="noreferrer" className="mt-4 flex min-h-11 items-center gap-2 break-all text-sm text-emerald-300">View evidence <ExternalLink className="h-4 w-4"/></a>}
          <div className="mt-7 grid grid-cols-2 gap-3 border-t border-white/10 pt-5"><Stat label="Transaction" value={txStatus}/><Stat label="Consensus" value={txResult}/></div>
          {txHash && <a href={`${EXPLORER}/tx/${txHash}`} target="_blank" rel="noreferrer" className="mt-4 block break-all font-mono text-xs text-emerald-300">{txHash}</a>}
        </aside>
      </section>
    </div>
  </main>;
}

function Stat({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border border-white/10 bg-black/20 p-3"><p className="text-xs uppercase tracking-wider text-white/45">{label}</p><p className="mt-1 break-words text-sm font-bold">{value}</p></div>; }

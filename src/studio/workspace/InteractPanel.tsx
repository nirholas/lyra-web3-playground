/**
 * Interact stage: every function of a deployed contract as a form. Reads run
 * as static calls, writes as signed transactions from the chosen account, and
 * results, gas and emitted events are decoded against every ABI deployed in
 * this session.
 */

import { useMemo, useState, type ReactNode } from 'react';
import { BookOpen, Check, ChevronRight, Copy, Loader2, PenLine, Rocket, Zap } from 'lucide-react';
import { FunctionFragment, Interface, parseEther, type InterfaceAbi } from 'ethers';
import type { AbiItem } from '../../services/solidityCompiler';
import type { VmLog } from '../../services/browserEvm';
import { formatResult, parseAbiArguments, toDisplayValue } from '../../utils/abiArgs';
import { cn } from '../../utils/helpers';
import { Badge, Button, EmptyState } from '../ui';
import { ArgInputs, type AddressOption } from './ArgInputs';
import type { WorkspaceModel } from './model';
import { useSessions, type Session } from './session';
import type { DeployedContract } from './types';

interface CallOutcome {
  status: 'running' | 'ok' | 'err';
  text?: string;
  gas?: bigint;
  txHash?: string;
  events?: DecodedEvent[];
}

interface DecodedEvent {
  name: string;
  emitter: string;
  args: string;
}

function short(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function signatureOf(item: AbiItem): string {
  return FunctionFragment.from(item as never).format();
}

function decodeLogs(logs: VmLog[], deployed: DeployedContract[]): DecodedEvent[] {
  return logs.map((log) => {
    const owner = deployed.find((d) => d.address.toLowerCase() === log.address.toLowerCase());
    const candidates = owner ? [owner, ...deployed.filter((d) => d !== owner)] : deployed;
    for (const d of candidates) {
      try {
        const parsed = new Interface(d.abi as InterfaceAbi).parseLog({ topics: log.topics, data: log.data });
        if (parsed) {
          const named = parsed.fragment.inputs.map((input, i) => `${input.name || i}: ${JSON.stringify(toDisplayValue(parsed.args[i]))}`);
          return { name: parsed.name, emitter: owner?.name ?? short(log.address), args: named.join(', ') };
        }
      } catch {
        // Not this ABI's event: try the next one.
      }
    }
    return { name: `topic ${log.topics[0]?.slice(0, 10) ?? 'anonymous'}`, emitter: owner?.name ?? short(log.address), args: log.data };
  });
}

function FunctionCard({
  item,
  contract,
  session,
  from,
  addresses,
  onResult,
}: {
  item: AbiItem;
  contract: DeployedContract;
  session: Session;
  from: string;
  addresses: AddressOption[];
  onResult: (level: 'ok' | 'err', text: string, detail?: string) => void;
}) {
  const readOnly = item.stateMutability === 'view' || item.stateMutability === 'pure';
  const payable = item.stateMutability === 'payable';
  const inputs = item.inputs ?? [];
  const [open, setOpen] = useState(readOnly && inputs.length === 0);
  const [values, setValues] = useState<Record<string, string>>({});
  const [ether, setEther] = useState('');
  const [outcome, setOutcome] = useState<CallOutcome | null>(null);
  const signature = signatureOf(item);

  const run = async () => {
    setOutcome({ status: 'running' });
    try {
      const args = parseAbiArguments(inputs, values);
      const value = payable && ether.trim() ? parseEther(ether.trim()) : 0n;
      const res = await session.evm.invoke({ from, to: contract.address, abi: contract.abi as InterfaceAbi, functionName: signature, args, value, readOnly });
      if (res.error) {
        setOutcome({ status: 'err', text: res.error, gas: res.tx?.gasUsed, txHash: res.tx?.txHash });
        onResult('err', `${contract.name}.${item.name} reverted`, res.error);
        return;
      }
      const text = formatResult(res.result);
      const events = res.tx ? decodeLogs(res.tx.logs, session.deployed) : [];
      setOutcome({ status: 'ok', text, gas: res.tx?.gasUsed ?? res.call?.gasUsed, txHash: res.tx?.txHash, events });
      onResult('ok', readOnly ? `${contract.name}.${item.name}() → ${text || '(no return value)'}` : `${contract.name}.${item.name} mined in block ${res.tx?.blockNumber}`, res.tx ? `gas ${res.tx.gasUsed.toLocaleString()}\ntx ${res.tx.txHash}` : undefined);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setOutcome({ status: 'err', text: message });
    }
  };

  return (
    <li className="overflow-hidden rounded-xl border border-s-line bg-s-panel">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left hover:bg-s-raised/60 focus-visible:bg-s-raised/60 focus-visible:outline-none">
        <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-s-faint transition-transform', open && 'rotate-90')} />
        <span className="font-mono text-[13px] text-s-text">{item.name}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-s-faint">({inputs.map((p) => p.type).join(', ')})</span>
        {payable && <Badge tone="warn">payable</Badge>}
        {outcome?.status === 'ok' && readOnly && outcome.text && <span className="max-w-[40%] truncate font-mono text-[12px] text-s-accent">{outcome.text}</span>}
      </button>
      {open && (
        <div className="space-y-3 border-t border-s-line px-3.5 py-3">
          <ArgInputs params={inputs} values={values} onChange={(k, v) => setValues((s) => ({ ...s, [k]: v }))} addresses={addresses} />
          {payable && (
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-s-text">Value (ETH)</span>
              <input value={ether} onChange={(e) => setEther(e.target.value)} inputMode="decimal" placeholder="0" className="h-8 w-full rounded-lg border border-s-line bg-s-panel px-2.5 font-mono text-[12.5px] text-s-text hover:border-s-line-strong focus:border-s-accent focus:outline-none" />
            </label>
          )}
          <div className="flex items-center gap-3">
            <Button size="sm" variant={readOnly ? 'secondary' : 'primary'} onClick={run} disabled={outcome?.status === 'running'}>
              {outcome?.status === 'running' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : readOnly ? <BookOpen className="h-3.5 w-3.5" /> : <Zap className="h-3.5 w-3.5" />}
              {readOnly ? 'Call' : 'Transact'}
            </Button>
            {outcome?.gas !== undefined && <span className="text-[12px] text-s-faint">{outcome.gas.toLocaleString()} gas</span>}
          </div>
          {outcome && outcome.status !== 'running' && (
            <div className={cn('rounded-lg border px-3 py-2', outcome.status === 'ok' ? 'border-s-line bg-s-bg/60' : 'border-s-err/30 bg-s-err/10')}>
              {outcome.status === 'err' ? (
                <p role="alert" className="whitespace-pre-wrap text-[12.5px] text-s-err">{outcome.text}</p>
              ) : (
                <>
                  <p className="break-all font-mono text-[12.5px] text-s-text">{outcome.text || (readOnly ? '(no return value)' : 'Transaction succeeded')}</p>
                  {outcome.txHash && <p className="mt-1 truncate font-mono text-[11px] text-s-faint">tx {outcome.txHash}</p>}
                  {outcome.events && outcome.events.length > 0 && (
                    <ul className="mt-2 space-y-1 border-t border-s-line pt-2">
                      {outcome.events.map((ev, i) => (
                        <li key={i} className="font-mono text-[11.5px] text-s-muted">
                          <span className="text-s-accent">{ev.name}</span> <span className="text-s-faint">from {ev.emitter}</span>
                          <span className="block break-all pl-3">{ev.args}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export function InteractPanel({ model, session, onDeploy }: { model: WorkspaceModel; session: Session; onDeploy: () => void }) {
  const userDeployed = session.deployed.filter((d) => d.role !== 'pool-manager');
  const contract: DeployedContract | undefined =
    session.deployed.find((d) => d.address === session.selected) ?? userDeployed[userDeployed.length - 1] ?? session.deployed[session.deployed.length - 1];
  const [from, setFrom] = useState(session.evm.accounts[0].address);
  const [copied, setCopied] = useState(false);

  const functions = useMemo(() => (contract?.abi ?? []).filter((a) => a.type === 'function' && a.name), [contract]);
  const reads = functions.filter((f) => f.stateMutability === 'view' || f.stateMutability === 'pure');
  const writes = functions.filter((f) => !(f.stateMutability === 'view' || f.stateMutability === 'pure'));

  if (!contract) {
    return (
      <div className="grid h-full place-items-center p-6">
        <EmptyState
          icon={<Rocket className="h-5 w-5" />}
          title="Nothing deployed yet"
          body="Deploy a contract to the in-browser chain, then call its functions here."
          action={
            <Button variant="primary" onClick={onDeploy}>
              Go to Deploy
            </Button>
          }
        />
      </div>
    );
  }

  const addresses: AddressOption[] = [
    ...session.evm.accounts.map((a, i) => ({ address: a.address, label: `Account ${i + 1}` })),
    ...session.deployed.map((d) => ({ address: d.address, label: d.name })),
  ];
  const log = (level: 'ok' | 'err', text: string, detail?: string) => useSessions.getState().log(model.key, level, text, detail);
  const select = (address: string) => useSessions.getState().patch(model.key, { selected: address });

  const copy = async () => {
    await navigator.clipboard.writeText(contract.address);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const section = (title: string, icon: ReactNode, items: AbiItem[]) =>
    items.length > 0 && (
      <section className="mt-6">
        <p className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-s-muted">
          {icon}
          {title}
          <span className="text-s-faint">{items.length}</span>
        </p>
        <ul className="space-y-2">
          {items.map((item) => (
            <FunctionCard key={`${contract.address}:${signatureOf(item)}`} item={item} contract={contract} session={session} from={from} addresses={addresses} onResult={log} />
          ))}
        </ul>
      </section>
    );

  return (
    <div className="studio-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-[760px] px-6 py-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-[17px] font-semibold text-s-text">
              {contract.name}
              {contract.role === 'hook' && <Badge tone="accent">hook</Badge>}
              {contract.role === 'pool-manager' && <Badge>pool manager</Badge>}
            </h2>
            <button type="button" onClick={copy} className="mt-0.5 flex items-center gap-1.5 rounded font-mono text-[12.5px] text-s-muted hover:text-s-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-s-accent/30" title="Copy address">
              {contract.address}
              {copied ? <Check className="h-3.5 w-3.5 text-s-ok" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
          <div className="flex gap-2">
            {session.deployed.length > 1 && (
              <select aria-label="Deployed contract" value={contract.address} onChange={(e) => select(e.target.value)} className="h-9 rounded-lg border border-s-line bg-s-panel px-2.5 text-[13px] text-s-text hover:border-s-line-strong focus:border-s-accent focus:outline-none">
                {session.deployed.map((d) => (
                  <option key={d.address} value={d.address}>
                    {d.name} {short(d.address)}
                  </option>
                ))}
              </select>
            )}
            <select aria-label="Send from" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 rounded-lg border border-s-line bg-s-panel px-2.5 font-mono text-[12.5px] text-s-text hover:border-s-line-strong focus:border-s-accent focus:outline-none">
              {session.evm.accounts.map((a, i) => (
                <option key={a.address} value={a.address}>
                  Account {i + 1} {short(a.address)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {contract.hookPermissions && (
          <div className="mt-4 rounded-xl border border-s-line bg-s-panel px-4 py-3">
            <p className="text-[12px] font-medium text-s-muted">Callbacks encoded in the address</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {contract.hookPermissions.length === 0 ? <span className="text-[12.5px] text-s-faint">none</span> : contract.hookPermissions.map((p) => <Badge key={p} tone="accent">{p}</Badge>)}
            </div>
          </div>
        )}

        {functions.length === 0 && <p className="mt-6 text-[13px] text-s-muted">This contract exposes no external functions.</p>}
        {section('Read', <BookOpen className="h-3.5 w-3.5" />, reads)}
        {section('Write', <PenLine className="h-3.5 w-3.5" />, writes)}
      </div>
    </div>
  );
}

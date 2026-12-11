/**
 * Deploy stage. Plain contracts deploy with CREATE. A v4 hook needs a
 * PoolManager first and an address whose low bits match its callbacks, so the
 * panel compiles and deploys the project's own pinned v4-core PoolManager,
 * fills the IPoolManager argument, mines a CREATE2 salt and deploys through
 * the deterministic deployer, showing each step as it happens.
 */

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, Hammer, Loader2, Rocket, Wallet } from 'lucide-react';
import { formatEther, parseEther } from 'ethers';
import type { CompiledContract } from '../../services/solidityCompiler';
import { AbiArgumentError, parseAbiArgument } from '../../utils/abiArgs';
import { cn } from '../../utils/helpers';
import { catalog } from '../catalog';
import { isHookAbi } from '../lib/hookDeploy';
import { compilePoolManager, findV4Core } from '../lib/poolManager';
import { constructorOf, DeployError, deployHook, deployPlain, isPoolManagerParam } from '../lib/deployFlow';
import { useStudio } from '../store';
import { Badge, Button, EmptyState } from '../ui';
import { ArgInputs, type AddressOption } from './ArgInputs';
import { paramKey } from './paramKey';
import type { WorkspaceModel } from './model';
import type { DeployedContract } from './types';
import { useSessions, type Session } from './session';

type StepState = 'todo' | 'active' | 'done';

function short(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function DeployPanel({ model, session, stale, onBuild, onDeployed }: { model: WorkspaceModel; session: Session; stale: boolean; onBuild: () => void; onDeployed: (address: string) => void }) {
  const markSetup = useStudio((s) => s.markSetup);
  const contracts = useMemo(() => (session.build.output?.success ? session.build.output.contracts.filter((c) => c.bytecode.length > 2) : []), [session.build.output]);
  const [name, setName] = useState('');
  const contract: CompiledContract | undefined = contracts.find((c) => c.name === name) ?? contracts[contracts.length - 1];
  const [from, setFrom] = useState(session.evm.accounts[0].address);
  const [values, setValues] = useState<Record<string, string>>({});
  const [ether, setEther] = useState('');
  const [balances, setBalances] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [steps, setSteps] = useState<Record<string, StepState>>({});

  const isHook = contract ? isHookAbi(contract.abi) : false;
  const v4 = useMemo(() => (isHook && model.source.repo ? findV4Core(model.source, catalog.dependencies) : null), [isHook, model.source]);
  const poolManager = session.deployed.find((d) => d.role === 'pool-manager');
  const ctor = contract ? constructorOf(contract.abi) : undefined;
  const params = ctor?.inputs ?? [];
  const payable = ctor?.stateMutability === 'payable';

  const addresses: AddressOption[] = [
    ...session.evm.accounts.map((a, i) => ({ address: a.address, label: `Account ${i + 1}` })),
    ...session.deployed.map((d) => ({ address: d.address, label: d.name })),
  ];

  useEffect(() => {
    let cancelled = false;
    Promise.all(session.evm.accounts.map(async (a) => [a.address, formatEther(await session.evm.getBalance(a.address))] as const)).then(
      (entries) => !cancelled && setBalances(Object.fromEntries(entries))
    );
    return () => {
      cancelled = true;
    };
  }, [session.evm, session.deployed.length, busy]);

  if (!session.build.output?.success) {
    return (
      <div className="grid h-full place-items-center p-6">
        <EmptyState
          icon={<Hammer className="h-5 w-5" />}
          title={session.build.status === 'failed' ? 'The last build failed' : 'Build before deploying'}
          body="Deploying uses the bytecode from a successful build of the open file."
          action={
            <Button variant="primary" onClick={onBuild}>
              Build now
            </Button>
          }
        />
      </div>
    );
  }

  if (!contract) {
    return (
      <div className="grid h-full place-items-center p-6">
        <EmptyState icon={<Rocket className="h-5 w-5" />} title="Nothing to deploy in this file" body="The build produced only interfaces, libraries or abstract contracts. Open the file that defines a concrete contract and build it." />
      </div>
    );
  }

  const locked: Record<string, string> = {};
  if (isHook) {
    params.forEach((p, i) => {
      if (isPoolManagerParam(p)) locked[paramKey(p, i)] = poolManager ? `PoolManager deployed at ${short(poolManager.address)}` : 'Filled with the PoolManager deployed in step 1';
    });
  }

  const log = (level: 'info' | 'ok' | 'warn' | 'err', text: string, detail?: string) => useSessions.getState().log(model.key, level, text, detail);
  const record = (entry: DeployedContract) =>
    useSessions.getState().patch(model.key, (s) => ({ deployed: [...s.deployed, entry], selected: entry.role === 'pool-manager' ? s.selected : entry.address }));

  const deploy = async () => {
    setError(null);
    setBusy(true);
    setSteps({});
    try {
      let pmAddress = poolManager?.address;
      if (isHook) {
        if (!pmAddress) {
          if (!v4) throw new DeployError('This hook project has no v4-core submodule to build a PoolManager from.');
          setSteps({ pm: 'active' });
          setProgress('Compiling PoolManager from the pinned v4-core (via IR, once per visit)');
          log('info', `Compiling PoolManager from ${v4.repo}@${v4.sha.slice(0, 7)}`);
          const pm = await compilePoolManager(model.source, catalog.dependencies, v4, (m) => setProgress(`PoolManager: ${m}`));
          setProgress('Deploying PoolManager');
          const deployed = await deployPlain(session.evm, from, pm, [from], 0n);
          pmAddress = deployed.address;
          record({ address: deployed.address, name: 'PoolManager', abi: pm.abi, source: pm.source, txHash: deployed.tx.txHash, gasUsed: deployed.tx.gasUsed, at: Date.now(), role: 'pool-manager' });
          log('ok', `PoolManager deployed at ${deployed.address}`, `gas ${deployed.tx.gasUsed.toLocaleString()}\ntx ${deployed.tx.txHash}`);
        }
        setSteps({ pm: 'done', mine: 'active' });
      }
      const args = params.map((p, i) => {
        const key = paramKey(p, i);
        if (isHook && isPoolManagerParam(p)) return pmAddress;
        return parseAbiArgument(p, values[key] ?? '');
      });
      const value = payable && ether.trim() ? parseEther(ether.trim()) : 0n;

      if (isHook) {
        const result = await deployHook(session.evm, from, contract, args, (m) => {
          setProgress(m);
          if (m.startsWith('Deploying')) setSteps({ pm: 'done', mine: 'done', deploy: 'active' });
        });
        setSteps({ pm: 'done', mine: 'done', deploy: 'done' });
        record({ address: result.address, name: contract.name, abi: contract.abi, source: contract.source, txHash: result.tx.txHash, gasUsed: result.tx.gasUsed, at: Date.now(), role: 'hook', hookPermissions: result.permissions });
        log('ok', `${contract.name} deployed at ${result.address}`, `callbacks ${result.permissions.join(', ') || 'none'}\nsalt found after ${result.attempts.toLocaleString()} tries\ngas ${result.tx.gasUsed.toLocaleString()}\ntx ${result.tx.txHash}`);
        onDeployed(result.address);
      } else {
        setProgress(`Deploying ${contract.name}`);
        const result = await deployPlain(session.evm, from, contract, args, value);
        record({ address: result.address, name: contract.name, abi: contract.abi, source: contract.source, txHash: result.tx.txHash, gasUsed: result.tx.gasUsed, at: Date.now(), role: 'contract' });
        log('ok', `${contract.name} deployed at ${result.address}`, `gas ${result.tx.gasUsed.toLocaleString()}\ntx ${result.tx.txHash}`);
        onDeployed(result.address);
      }
      markSetup('deployed');
    } catch (e) {
      const message = e instanceof AbiArgumentError || e instanceof DeployError || e instanceof Error ? e.message : String(e);
      setError(message);
      log('err', `Deploying ${contract.name} failed`, message);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const hookSteps: { id: string; title: string; body: string }[] = [
    { id: 'pm', title: poolManager ? `PoolManager at ${short(poolManager.address)}` : 'Deploy a PoolManager', body: v4 ? `Built from ${v4.repo}@${v4.sha.slice(0, 7)} with v4-core's settings` : 'No v4-core submodule found' },
    { id: 'mine', title: 'Mine the hook address', body: 'The low 14 bits of the address must equal the callbacks getHookPermissions() returns' },
    { id: 'deploy', title: 'Deploy with CREATE2', body: 'Through the deterministic deployer at 0x4e59...956C, as a Foundry script would' },
  ];

  return (
    <div className="studio-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-[720px] px-6 py-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-semibold text-s-text">Deploy</h2>
            <p className="mt-0.5 text-[13px] text-s-muted">To the in-browser chain (Cancun). No wallet, no funds, nothing leaves this tab.</p>
          </div>
          {isHook && <Badge tone="accent">v4 hook</Badge>}
        </div>

        {stale && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-s-warn/30 bg-s-warn/5 px-4 py-2.5 text-[13px] text-s-text">
            Files changed since the last build.
            <Button size="sm" onClick={onBuild}>
              Build again
            </Button>
          </div>
        )}

        <div className="mt-5 space-y-4 rounded-2xl border border-s-line bg-s-panel p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-s-muted">Contract</span>
              <select value={contract.name} onChange={(e) => { setName(e.target.value); setValues({}); }} className="h-9 w-full rounded-lg border border-s-line bg-s-panel px-2.5 text-[13.5px] text-s-text hover:border-s-line-strong focus:border-s-accent focus:outline-none">
                {contracts.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-s-muted">From</span>
              <select value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-full rounded-lg border border-s-line bg-s-panel px-2.5 font-mono text-[12.5px] text-s-text hover:border-s-line-strong focus:border-s-accent focus:outline-none">
                {session.evm.accounts.map((a, i) => (
                  <option key={a.address} value={a.address}>
                    {`Account ${i + 1}  ${short(a.address)}  ${balances[a.address] ? `${Number(balances[a.address]).toFixed(3)} ETH` : ''}`}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {params.length > 0 && (
            <div>
              <p className="mb-2 text-[12px] font-medium text-s-muted">Constructor</p>
              <ArgInputs params={params} values={values} onChange={(k, v) => setValues((s) => ({ ...s, [k]: v }))} addresses={addresses} locked={locked} />
            </div>
          )}

          {payable && (
            <label className="block">
              <span className="mb-1 block text-[12px] font-medium text-s-muted">Value (ETH)</span>
              <input value={ether} onChange={(e) => setEther(e.target.value)} placeholder="0" inputMode="decimal" className="h-8 w-full rounded-lg border border-s-line bg-s-panel px-2.5 font-mono text-[12.5px] text-s-text focus:border-s-accent focus:outline-none" />
            </label>
          )}

          {isHook && (
            <ol className="space-y-2 rounded-xl border border-s-line bg-s-bg/50 p-3">
              {hookSteps.map((s) => {
                const state: StepState = s.id === 'pm' && poolManager && !steps.pm ? 'done' : steps[s.id] ?? 'todo';
                return (
                  <li key={s.id} className="flex gap-2.5">
                    {state === 'done' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-s-ok" /> : state === 'active' ? <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-s-accent" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-s-faint" />}
                    <div>
                      <p className={cn('text-[13px]', state === 'todo' ? 'text-s-muted' : 'text-s-text')}>{s.title}</p>
                      <p className="text-[12px] text-s-faint">{s.body}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {error && (
            <p role="alert" className="whitespace-pre-wrap rounded-lg border border-s-err/30 bg-s-err/10 px-3 py-2 text-[13px] text-s-err">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-1.5 truncate text-[12px] text-s-faint">
              <Wallet className="h-3.5 w-3.5 shrink-0" />
              {progress ?? '5 funded test accounts, 100 ETH each'}
            </span>
            <Button variant="primary" onClick={deploy} disabled={busy || stale}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
              {busy ? 'Deploying' : `Deploy ${contract.name}`}
            </Button>
          </div>
        </div>

        {session.deployed.length > 0 && (
          <div className="mt-6">
            <p className="mb-2 text-[12px] font-medium text-s-muted">Deployed this visit</p>
            <ul className="divide-y divide-s-line overflow-hidden rounded-xl border border-s-line bg-s-panel">
              {[...session.deployed].reverse().map((d) => (
                <li key={d.address} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-medium text-s-text">{d.name}</span>
                    <span className="block truncate font-mono text-[11.5px] text-s-faint">{d.address}</span>
                  </span>
                  {d.role !== 'contract' && <Badge tone={d.role === 'hook' ? 'accent' : 'neutral'}>{d.role === 'hook' ? 'hook' : 'pool manager'}</Badge>}
                  <Button size="sm" variant="ghost" onClick={() => onDeployed(d.address)}>
                    Interact
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

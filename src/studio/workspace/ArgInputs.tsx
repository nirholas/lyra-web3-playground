/**
 * Inputs for ABI parameters. Addresses offer the session accounts and the
 * contracts deployed so far; arrays and tuples take JSON.
 */

import { useId } from 'react';
import type { AbiParameter } from '../../services/solidityCompiler';
import { paramKey } from './paramKey';

export interface AddressOption {
  address: string;
  label: string;
}


function placeholderFor(type: string): string {
  if (type.endsWith(']')) return 'JSON array, for example [1, 2]';
  if (type.startsWith('tuple')) return 'JSON array of the fields';
  if (type === 'address') return '0x...';
  if (type === 'bool') return 'true or false';
  if (type.startsWith('uint') || type.startsWith('int')) return '0';
  if (type.startsWith('bytes')) return '0x';
  return type;
}

export function ArgInputs({
  params,
  values,
  onChange,
  addresses,
  locked = {},
}: {
  params: AbiParameter[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  addresses: AddressOption[];
  /** Keys filled by the workspace, shown read-only with the reason. */
  locked?: Record<string, string>;
}) {
  const listId = useId();
  if (params.length === 0) return null;
  return (
    <div className="space-y-2">
      <datalist id={listId}>
        {addresses.map((a) => (
          <option key={a.address} value={a.address}>
            {a.label}
          </option>
        ))}
      </datalist>
      {params.map((param, i) => {
        const key = paramKey(param, i);
        const lockReason = locked[key];
        return (
          <label key={key} className="block">
            <span className="mb-1 flex items-baseline justify-between gap-2 text-[12px]">
              <span className="font-medium text-s-text">{param.name || `argument ${i + 1}`}</span>
              <span className="truncate font-mono text-[11px] text-s-faint">{param.internalType?.replace(/^contract /, '') ?? param.type}</span>
            </span>
            <input
              value={values[key] ?? ''}
              onChange={(e) => onChange(key, e.target.value)}
              readOnly={Boolean(lockReason)}
              list={param.type === 'address' ? listId : undefined}
              placeholder={placeholderFor(param.type)}
              spellCheck={false}
              className="h-8 w-full rounded-lg border border-s-line bg-s-panel px-2.5 font-mono text-[12.5px] text-s-text placeholder:text-s-faint hover:border-s-line-strong focus:border-s-accent focus:outline-none focus:ring-2 focus:ring-s-accent/20 read-only:bg-s-raised read-only:text-s-muted"
            />
            {lockReason && <span className="mt-0.5 block text-[11.5px] text-s-faint">{lockReason}</span>}
          </label>
        );
      })}
    </div>
  );
}

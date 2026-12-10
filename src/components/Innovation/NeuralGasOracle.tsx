/**
 * Gas Pattern Scanner (file kept as NeuralGasOracle.tsx so the sandbox panel
 * and the standalone page keep their imports).
 *
 * What it does: reads the Solidity source with regular expressions, counts the
 * constructs that usually dominate gas cost (storage mappings, dynamic arrays,
 * loops, external calls, revert strings, events) and shows the standard
 * optimization advice for each one. It does not run a model, measure gas or
 * predict prices. For measured numbers use the compile output in the IDE.
 */

import { useState } from 'react';
import { Brain, CheckCircle, ScanSearch, Sparkles } from 'lucide-react';

interface GasPattern {
  id: string;
  name: string;
  why: string;
  advice: string[];
  pattern: RegExp;
}

interface PatternHit {
  id: string;
  name: string;
  why: string;
  advice: string[];
  count: number;
}

export const GAS_PATTERNS: GasPattern[] = [
  {
    id: 'mapping',
    name: 'Storage mappings',
    why: 'Every first write to a new mapping slot is a storage write, the most expensive common operation.',
    advice: ['Pack small values into one slot with a struct.', 'Use uint128 or smaller where the range allows it and values share a slot.'],
    pattern: /\bmapping\s*\(/g,
  },
  {
    id: 'dynamic-array',
    name: 'Dynamic arrays',
    why: 'Pushing to a storage array writes the element and the length slot.',
    advice: ['Use a fixed-size array when the length is known.', 'Prefer mappings over arrays you iterate on chain.'],
    pattern: /\b\w+\s*\[\s*\]/g,
  },
  {
    id: 'loop',
    name: 'Loops',
    why: 'Cost grows with every iteration and an unbounded loop can run out of gas.',
    advice: ['Cache the array length in a local variable before the loop.', 'Use unchecked { ++i; } for the counter when overflow is impossible.', 'Bound the iterations or move the work off chain.'],
    pattern: /\b(?:for|while)\s*\(/g,
  },
  {
    id: 'external-call',
    name: 'External calls',
    why: 'Each call to another contract or address costs gas and hands control to untrusted code.',
    advice: ['Batch calls when the callee allows it.', 'Use staticcall-style view functions for reads.', 'Update state before the call (checks-effects-interactions).'],
    pattern: /\.(?:call|delegatecall|staticcall|transfer|send)\b/g,
  },
  {
    id: 'revert-string',
    name: 'Revert strings',
    why: 'Each revert string is stored in the contract bytecode and returned on failure.',
    advice: ['Replace require(cond, "text") with a custom error and revert.'],
    pattern: /\brequire\s*\([^;]*,\s*"/g,
  },
  {
    id: 'event',
    name: 'Events',
    why: 'Events are cheaper than storage but cost grows with the number of indexed fields and data bytes.',
    advice: ['Index only the fields you filter on.', 'Emit after the state change it describes.'],
    pattern: /\bemit\s+\w+/g,
  },
];

/** Count each gas-relevant pattern in the source. Pure, so it can be tested. */
export function scanGasPatterns(source: string): PatternHit[] {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const hits: PatternHit[] = [];
  for (const p of GAS_PATTERNS) {
    const count = withoutComments.match(p.pattern)?.length ?? 0;
    if (count > 0) hits.push({ id: p.id, name: p.name, why: p.why, advice: p.advice, count });
  }
  return hits;
}

export default function NeuralGasOracle({
  code,
  onLog,
}: {
  code: string;
  onLog: (type: 'info' | 'success' | 'error' | 'warning', message: string) => void;
}) {
  const [hits, setHits] = useState<PatternHit[] | null>(null);

  const scan = () => {
    const found = scanGasPatterns(code);
    setHits(found);
    onLog(
      found.length > 0 ? 'success' : 'info',
      found.length > 0
        ? `Gas pattern scan found ${found.length} kinds of gas-relevant code`
        : 'Gas pattern scan found none of the patterns it looks for'
    );
  };

  return (
    <div className="h-full flex flex-col bg-gradient-to-br from-cyan-50 to-blue-50 dark:from-gray-900 dark:to-cyan-900/20">
      <div className="p-4 bg-gradient-to-r from-cyan-600 to-blue-600 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Brain className="w-6 h-6" />
            <h3 className="font-bold text-lg">Gas Pattern Scanner</h3>
            <span className="px-2 py-0.5 text-xs bg-amber-400/20 text-amber-200 rounded border border-amber-400/30">
              Heuristic
            </span>
          </div>
          <button
            onClick={scan}
            className="px-3 py-2 bg-white/20 hover:bg-white/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white rounded-lg text-sm font-medium transition-all flex items-center"
          >
            <ScanSearch className="w-4 h-4 mr-2" />
            Scan contract
          </button>
        </div>
        <p className="text-xs text-cyan-100 mt-2">
          Counts gas-heavy constructs in your source with pattern matching and lists the usual fixes. It does not
          measure or predict gas. Compile in the IDE for real estimates.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {hits === null && (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400">
            <Brain className="w-16 h-16 mx-auto mb-4 opacity-20" />
            <p className="text-sm">Ready to scan</p>
            <p className="text-xs mt-2">Click "Scan contract" to list gas-relevant patterns in the code on the left.</p>
          </div>
        )}

        {hits !== null && hits.length === 0 && (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400">
            <p className="text-sm">None of the patterns it looks for appear in this code.</p>
            <p className="text-xs mt-2">It checks mappings, dynamic arrays, loops, external calls, revert strings and events.</p>
          </div>
        )}

        {hits?.map((hit) => (
          <div key={hit.id} className="p-4 bg-white dark:bg-gray-800 rounded-xl border-2 border-cyan-200 dark:border-cyan-800">
            <div className="flex items-start justify-between mb-2">
              <h5 className="font-bold text-lg">{hit.name}</h5>
              <span className="px-3 py-1 bg-cyan-100 dark:bg-cyan-900/30 text-cyan-700 dark:text-cyan-300 rounded-full text-sm font-bold">
                {hit.count} in code
              </span>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">{hit.why}</p>
            <h6 className="text-xs font-bold text-gray-600 dark:text-gray-400 mb-2 flex items-center">
              <Sparkles className="w-3 h-3 mr-1" />
              Common fixes
            </h6>
            <ul className="space-y-1">
              {hit.advice.map((tip) => (
                <li key={tip} className="text-xs text-gray-700 dark:text-gray-300 flex items-start">
                  <CheckCircle className="w-3 h-3 mr-2 mt-0.5 text-cyan-600 flex-shrink-0" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

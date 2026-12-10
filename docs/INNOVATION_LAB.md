<!--
  ✨ built by nich
  🌐 GitHub: github.com/nirholas
-->

# Innovation Lab - Experimental Features

The Innovation Lab holds six small **concept demos** that explore ideas for the smart contract workflow. They run entirely in the browser. None of them calls an AI model, a server or a blockchain, and none of them is an audit or a measurement tool.

> **Note**: Every feature below is either a rule-based text check or a scripted simulation with random outcomes. Each section says which. For real compiles, tests and deploys use the Solidity IDE.

---

## Accessing Innovation Mode

### Method 1: Innovation Showcase Page
Visit [smart-contract-playground.nirholas.workers.dev/innovation](https://smart-contract-playground.nirholas.workers.dev/innovation) to see all demos.

### Method 2: Enable in Interactive Sandbox
1. Go to [smart-contract-playground.nirholas.workers.dev/sandbox](https://smart-contract-playground.nirholas.workers.dev/sandbox)
2. Look for the "Innovation Mode" toggle in the toolbar
3. Enable to unlock additional panel tabs

### Method 3: Direct Links

| Feature | Direct URL |
|---------|------------|
| AI Code Whisperer | [/innovation/ai-whisperer](https://smart-contract-playground.nirholas.workers.dev/innovation/ai-whisperer) |
| Contract Time Machine | [/innovation/time-machine](https://smart-contract-playground.nirholas.workers.dev/innovation/time-machine) |
| Exploit Lab | [/innovation/exploit-lab](https://smart-contract-playground.nirholas.workers.dev/innovation/exploit-lab) |
| Collaborative Arena | [/innovation/arena](https://smart-contract-playground.nirholas.workers.dev/innovation/arena) |
| Gas Pattern Scanner | [/innovation/gas-oracle](https://smart-contract-playground.nirholas.workers.dev/innovation/gas-oracle) |
| Cross-Chain Dream Weaver | [/innovation/cross-chain](https://smart-contract-playground.nirholas.workers.dev/innovation/cross-chain) |

---

## AI Code Whisperer

**Component:** `src/components/Innovation/AICodeWhisperer.tsx`

**What it is:** a set of keyword checks that re-run after you stop typing. No AI model is called.

- Flags a loop (`for` or `while`) and repeats the standard advice about bounded loops.
- Flags an external call that appears before a `require`, as a possible reentrancy ordering problem.
- Notes `onlyOwner` or `require(msg.sender` as access control.
- Flags code without `pragma solidity ^0.8` that uses `uint` arithmetic.
- Flags `.call(` without `(bool success,`.
- Mentions common OpenZeppelin token extensions when the code mentions `ERC20` or `token`.
- Notes when the contract is long (over 500 characters) and suggests splitting it.
- The voice button is a simulation: it does not use the microphone and runs one sample command after 3 seconds.

It finds only these patterns. It is not an audit and it misses most real issues.

---

## Contract Time Machine

**Component:** `src/components/Innovation/ContractTimeMachine.tsx`

**What it is:** a local snapshot list with a scripted simulation.

- Saves a snapshot of the editor every 5 seconds and on demand, kept in the browser tab.
- Restore a snapshot, or fork from it to try another implementation.
- Each snapshot shows a keyword score out of 100 that subtracts points for patterns such as `tx.origin`, `selfdestruct` and a missing `^0.8` pragma, and a rough gas figure that counts functions and storage keywords.
- Export the timeline as JSON.
- Future simulation runs four named scenarios with fixed odds and random results. It does not execute your contract and predicts nothing.

---

## Exploit Lab

**Component:** `src/components/Innovation/ExploitLab.tsx`

**What it is:** a keyword scan that picks from six scripted attack scenarios, plus an animated trace.

| Scenario | What it illustrates |
|----------|---------------------|
| Reentrancy | Recursive call exploitation |
| Integer overflow | Arithmetic wraparound |
| Front-running | Transaction ordering manipulation |
| Flash loan | Price manipulation with borrowed funds |
| Delegatecall | Storage collision through untrusted targets |
| Oracle manipulation | Price feed exploitation |

1. **Scan**: text matching suggests which scenarios may apply to your code.
2. **Simulate**: an animated trace steps through the attack. The outcome is random with scripted odds, and loss figures are illustrative.
3. **Learn**: each scenario lists the standard defense.

Nothing runs against a real contract and a failed or successful run says nothing about your code.

---

## Collaborative Arena

**Component:** `src/components/Innovation/CollaborativeArena.tsx`

**What it is:** a UI demo of a pair-programming session with scripted teammates.

- CodePilot, Professor AI and Security Auditor post canned messages picked at random. No AI model is called.
- Three challenges (DeFi token swap, NFT auction, multi-signature wallet) with a timer and in-app points.
- Submitting runs a simulated test with a random result. Your code is not executed.
- Points exist only in the page and are not rewards of any kind.

---

## Gas Pattern Scanner

**Component:** `src/components/Innovation/NeuralGasOracle.tsx` (file name kept from an earlier version)

**What it is:** a regular-expression scan, not a machine-learning model.

- Strips comments, then counts storage mappings, dynamic arrays, loops, external calls, revert strings and events.
- Shows why each pattern tends to cost gas and the usual fixes.
- Shows no gas numbers, accuracy or savings, because it measures nothing. Compile in the IDE for real estimates.

---

## Cross-Chain Dream Weaver

**Component:** `src/components/Innovation/CrossChainDreamWeaver.tsx`

**What it is:** a simulated multi-chain rollout.

- Models eight networks: Ethereum, Polygon, BSC, Arbitrum, Optimism, Avalanche, Fantom and Gnosis.
- Cost figures are illustrative. Progress bars, contract addresses and verification are generated locally.
- No transaction is sent and no wallet is needed. Real deploys happen in the Solidity IDE.

---

## Innovation Tour

**Component:** `src/components/Innovation/InnovationTour.tsx`

A guided introduction to the six demos above.

---

## Technical Architecture

### Component Location
All Innovation components are in `src/components/Innovation/`:

```
src/components/Innovation/
├── AICodeWhisperer.tsx      # Rule-based code checks
├── CollaborativeArena.tsx   # Scripted teammates and challenges
├── ContractTimeMachine.tsx  # Snapshots, forks, simulated futures
├── CrossChainDreamWeaver.tsx # Simulated multi-chain rollout
├── ExploitLab.tsx           # Simulated attack scenarios
├── InnovationTour.tsx       # Guided introduction
└── NeuralGasOracle.tsx      # Gas Pattern Scanner
```

### Standalone Pages
Each feature has a standalone page in `src/pages/innovation/`:

```
src/pages/innovation/
├── AICodeWhispererPage.tsx
├── CollaborativeArenaPage.tsx
├── ContractTimeMachinePage.tsx
├── CrossChainDreamWeaverPage.tsx
├── ExploitLabPage.tsx
├── NeuralGasOraclePage.tsx
└── index.ts
```

### State Management
- Local component state for UI
- Console logging through the `onLog` callback

---

## Related Documentation

- [IDE_GUIDE.md](IDE_GUIDE.md) - All development environments
- [SANDBOX_GUIDE.md](SANDBOX_GUIDE.md) - Premium sandbox features
- [QUICKSTART.md](QUICKSTART.md) - Getting started

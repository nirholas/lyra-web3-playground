# Smart Contract Playground

Write, compile, test and deploy Solidity smart contracts in your browser. No install, no wallet and no crypto needed to start.

**Live:** https://smart-contract-playground.nirholas.workers.dev

[![Live site](https://img.shields.io/badge/live-workers.dev-f38020?logo=cloudflare&logoColor=white)](https://smart-contract-playground.nirholas.workers.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black)](https://react.dev/)
[![Solidity](https://img.shields.io/badge/Solidity-0.8-363636?logo=solidity&logoColor=white)](https://soliditylang.org/)
[![Accessibility](https://img.shields.io/badge/a11y-WCAG%202.1%20AA-purple)](docs/ACCESSIBILITY.md)
[![i18n](https://img.shields.io/badge/languages-10-orange)](#internationalization)

Smart Contract Playground (formerly Lyra Web3 Playground) is a free, browser-based Solidity IDE and learning environment for Ethereum-style smart contracts. The Solidity compiler runs inside your browser, so your code never leaves your machine until you choose to deploy it. It ships 59 real open source Solidity repositories you can open, build and deploy, guided reads that walk through them, an AI assistant that knows the open file, 41 contract templates, 14 tutorials, an in-browser EVM and a 10-language interface.

---

## Start here: your first contract, with no wallet and no funds

This path runs entirely in your browser tab. You do not need a wallet, an account, an API key, test ETH or real money, and nothing you do can cost anything.

The quickest start is on the [home page](https://smart-contract-playground.nirholas.workers.dev/): press **Run it** on the Uniswap v4 hook card. The workspace opens the real repository, **Build** compiles it with its own Foundry settings, **Deploy** stands up a PoolManager, mines the hook address and deploys the hook, and **Interact** lets you call it. Or describe a contract in the prompt box and the AI writes it.

To start from a single file instead:

1. Open the [Solidity IDE](https://smart-contract-playground.nirholas.workers.dev/ide?type=solidity). It opens with an example contract, `StakingVault.sol`.
2. Press **Compile** (or `Ctrl+S`). Errors and warnings appear under the editor.
3. Open the **Deploy** panel. Leave the environment on **JavaScript VM**: a real EVM running in this tab with five test accounts funded with play ETH. Press **Deploy**.
4. Call the deployed contract. Send `0.01` ether to `deposit()`, then read `totalDeposits` and `getStakeInfo(<your account>)` to see the state change. Try sending `0.001` ether to `deposit()` to see a revert reason ("Below minimum deposit").
5. Reload the page to reset everything and start again.

When that works, pick another of the templates, or describe a contract in the [AI Contract Playground](https://smart-contract-playground.nirholas.workers.dev/playground): AI writes it, the compiler checks it, and one click opens it in the IDE. For guided exercises, see [Who is this for?](#who-is-this-for) below.

### Later, and only when you choose to: real networks

| Step | Needs | Costs |
|---|---|---|
| JavaScript VM (the path above) | Nothing | Nothing. Play ETH in your browser tab |
| Testnet, such as Sepolia | A browser wallet such as MetaMask, plus free test ETH from a faucet | Nothing. Test ETH has no value |
| Mainnet | A browser wallet holding real ETH | Real money. Every deploy and transaction pays gas, and deployed contracts cannot be undone |

Choose **Browser wallet** in the Deploy panel to use a testnet or mainnet: the IDE deploys to whatever network your wallet is connected to, so check the network in your wallet before you confirm. Stay on the JavaScript VM or a testnet while learning, and never paste a private key or seed phrase into any website, this one included.

## Environments

| Environment | URL | Use it for |
|---|---|---|
| Contracts | [`/contracts`](https://smart-contract-playground.nirholas.workers.dev/contracts) | Every public Solidity repository by nirholas, pinned to a commit. Open one to build, deploy and call it |
| Workspace | `/contracts/<id>`, `/workspace/<id>` | Files, editor, Build, Deploy and Interact stages, console and AI assistant for one project |
| Guided reads | [`/tutorials`](https://smart-contract-playground.nirholas.workers.dev/tutorials) | Walk through a real contract excerpt by excerpt, with a check at each step |
| Solidity IDE | [`/ide?type=solidity`](https://smart-contract-playground.nirholas.workers.dev/ide?type=solidity) | Compile, deploy and interact with contracts |
| Web sandbox | [`/ide?type=web`](https://smart-contract-playground.nirholas.workers.dev/ide?type=web) | Multi-file HTML, CSS, JS, React and Vue projects with live preview |
| Full-stack sandbox | [`/sandbox`](https://smart-contract-playground.nirholas.workers.dev/sandbox) | A contract plus its frontend in one workspace |
| AI contract playground | [`/playground`](https://smart-contract-playground.nirholas.workers.dev/playground) | Describe a contract in plain English, get compiled Solidity, then deploy it in the IDE |
| Full-stack demo | [`/fullstack-demo`](https://smart-contract-playground.nirholas.workers.dev/fullstack-demo) | A guided tour of a complete dApp |
| Interactive lessons | [`/learn`](https://smart-contract-playground.nirholas.workers.dev/learn) | Step-by-step exercises in the browser |
| Tutorials | [`/tutorials`](https://smart-contract-playground.nirholas.workers.dev/tutorials) | Written guides from beginner to advanced |
| Innovation lab | [`/innovation`](https://smart-contract-playground.nirholas.workers.dev/innovation) | Concept demos: rule-based code checks, code snapshots, simulated attacks, gas pattern scanner |
| Markets | [`/markets`](https://smart-contract-playground.nirholas.workers.dev/markets) | Live crypto prices, DeFi TVL and chain statistics |

## Who is this for?

| You are | Start here |
|---|---|
| New to blockchain | The [What is Web3?](https://smart-contract-playground.nirholas.workers.dev/tutorial/intro-web3) tutorial, then the [Smart Contract Basics example](https://smart-contract-playground.nirholas.workers.dev/example/smart-contract) |
| A JavaScript developer learning Solidity | The [first hook guide](https://smart-contract-playground.nirholas.workers.dev/guides/fee-ramp-hook), then the [ERC-20 example](https://smart-contract-playground.nirholas.workers.dev/example/erc20-token) |
| Building a dApp | Describe it in the prompt on the [home page](https://smart-contract-playground.nirholas.workers.dev/), fork one of the [contracts](https://smart-contract-playground.nirholas.workers.dev/contracts), or start from a template in the [IDE](https://smart-contract-playground.nirholas.workers.dev/ide) |
| Teaching a class or workshop | Share links to examples. Students code along in the browser with no setup |

## Features

### Solidity development
- The official solc compiler, loaded on demand and run in a Web Worker so the page never freezes. The version is picked from your `pragma`, or chosen by hand (0.6.x through 0.8.x)
- OpenZeppelin imports resolve automatically (Contracts 4.9.6 by default; pin another version with `@openzeppelin/contracts@5.1.0/...`)
- Errors and warnings underlined in the editor after each compile, with a clickable list
- A real EVM in the browser (ethereumjs) with five funded test accounts: deploy with constructor arguments, send ETH to payable functions, read return values and see revert reasons and gas used
- Or deploy to a testnet or mainnet through an injected wallet such as MetaMask
- Copy the ABI or bytecode in one click

### Contracts and guided reads
- [`/contracts`](https://smart-contract-playground.nirholas.workers.dev/contracts) lists 59 public repositories with Solidity in them, grouped as hook collections, Uniswap v4 hooks, Robinhood Chain, payments and toolkits. Each is pinned to a commit and carries its own `foundry.toml` settings (solc version, optimizer runs, via-IR, EVM version) and remappings
- Imports resolve from the repository first, then from its pinned libraries (OpenZeppelin, Uniswap v4-core and v4-periphery, solmate, forge-std and others) fetched from GitHub at the pinned commit
- Uniswap v4 hooks deploy in one click: a PoolManager compiled from v4-core, a CREATE2 salt mined so the hook address encodes its permission bits, and the hook deployed through the deterministic deployer
- Editing a catalog file forks it into **Your projects**, saved in this browser. Settings has an export and import
- Guided reads walk through a real contract one excerpt at a time with a check question per step, then open it in the workspace

### Workspace
- File tree, Monaco editor with compiler errors underlined, and Write, Build, Deploy and Interact stages
- Build runs solc in a Web Worker; Deploy targets the in-browser EVM with funded test accounts; Interact lists every read and write function with typed inputs, return values, events and gas
- The assistant panel answers questions about the open file, explains compiler errors and proposes edits as a diff you review before applying. It streams from Cloudflare Workers AI (`qwen2.5-coder-32b-instruct`), limited to 20 questions per minute per visitor
- `Ctrl+S` builds, `Ctrl+J` toggles the console

### Templates and examples
- 41 contract templates: 37 Solidity templates that compile as shipped (ERC-20, ERC-721 and ERC-1155 tokens, staking, an ERC-4626 vault, a DEX, NFT marketplaces, governance and DAOs, bridges) and 4 Solana programs written with Anchor (SPL token, NFT, staking, escrow) that are shown as code, since the browser compiler targets Solidity
- 14 interactive tutorials (10 beginner, 4 intermediate) and 15 runnable examples, each with a sandbox toggle

### Code sandboxes
- Monaco editor with split panes, file tabs and Vim mode
- Live preview with device presets (desktop, tablet, mobile) and auto-run on change
- Console panel that captures `console.log`, `warn` and `error` from the preview
- Export and share workspaces by link

### AI contract generation
- Describe a contract in plain English on [`/playground`](https://smart-contract-playground.nirholas.workers.dev/playground). Cloudflare Workers AI (`qwen2.5-coder-32b-instruct`) writes one Solidity file, and the browser compiles it with solc
- If it does not compile, the compiler errors go back to the model once and the corrected file is compiled again. **Fix with AI** repeats that on demand, also for code you edited
- **Deploy & test in IDE** opens the contract in the Solidity IDE, ready to deploy to the in-browser EVM or through your wallet
- Generation is limited to 6 requests per minute per visitor, and the shared free Workers AI allowance covers about 100 generations a day (it resets at 00:00 UTC)

### AI in the sandbox
- The AI panel in the [sandbox](https://smart-contract-playground.nirholas.workers.dev/sandbox) generates a contract through the same Workers AI endpoint as `/playground`. Its Explain and Test modes need the optional self-hosted backend and are hidden on the hosted site

### Accessibility
One-click profiles for low vision, blind, deaf, motor-impaired and cognitive needs, plus:
- High contrast, text up to 200%, color-blind filters, a reading guide and the OpenDyslexic font
- Dwell click, large click targets and full keyboard navigation (`Alt+A` opens the panel)
- Screen-reader announcements, text-to-speech and plain-English explanations of code

See [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md).

### Internationalization
- 10 languages: English, Spanish, Chinese, French, German, Japanese, Korean, Portuguese, Russian and Arabic
- Right-to-left layout for Arabic
- Translations come from Cloudflare Workers AI and are cached at the edge, so each string is translated once for every visitor

### Community
- Publish a project to a shareable link, explore the gallery, like, comment and fork
- Embed a shared project in your own site

## Run it locally

Requires Node.js 22.20+ or 24.5+.

```bash
git clone https://github.com/nirholas/smart-contract-playground.git
cd smart-contract-playground
npm install
npm run dev
```

Open http://localhost:3000.

### Environment variables

The playground runs with no configuration. Wallet login, the optional backend and community features read these values from `.env` (copy `.env.example`):

| Variable | Purpose |
|---|---|
| `VITE_PRIVY_APP_ID` | Privy app ID for wallet and email login |
| `VITE_API_URL` | Base URL of the optional backend in `server/` (default `http://localhost:3001/api`) |
| `VITE_INFURA_API_KEY` | Infura project ID for read-only RPC calls |
| `VITE_SUPABASE_URL` | Supabase project URL (community features) |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon key (community features) |

Every `VITE_` value is inlined into the client bundle and is public. Never put a private key or server secret in `.env`. Server secrets belong in `server/.env` (see `server/.env.example`).

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server on port 3000 |
| `npm run build` | Regenerate the tutorial and catalog id lists, type-check the app and the Worker, then build `dist/` |
| `npm run catalog` | Rebuild `src/studio/catalog.json` from every public Solidity repository on GitHub, then regenerate the Worker's id lists. Needs `gh` signed in |
| `npm run sitemap` | Regenerate `public/sitemap.xml` from the Worker route table |
| `npm test` | Vitest suite |
| `npm run lint` | ESLint |
| `npm run preview:cloudflare` | Build, then serve the site and Worker locally with `wrangler dev` on port 8787 |
| `npm run deploy:cloudflare` | Build, then deploy to Cloudflare Workers |

## Deploy to Cloudflare (free plan)

The live site runs on Cloudflare Workers with Static Assets. The built app in `dist/` is served from Cloudflare's edge, and a small Worker in [`worker/`](worker/) answers `/api/*`, writes each route's own title and canonical into the HTML and returns a real 404 for unknown paths. Everything fits the Workers free plan.

```bash
npx wrangler login              # or export CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID
npx wrangler kv namespace create TRANSLATIONS
# put the returned id in wrangler.jsonc under kv_namespaces
npm run deploy:cloudflare
```

No secrets are needed: translation and contract generation use the Workers AI binding, the KV namespace caches translations, and a Workers rate limiting binding caps generation per visitor. Full details, including rollback, are in [docs/deploy-cloudflare.md](docs/deploy-cloudflare.md).

The Express backend in [`server/`](server/) (server-side compile, deploy, faucet, IPFS) is optional and self-hosted. The hosted site does not need it, because compilation runs in the browser.

## Project structure

```
├── src/
│   ├── components/      React components (Accessibility, CodePlayground, Sandbox, Assistant, Tutorial, ...)
│   ├── studio/          The app shell, home, contracts, tutorials, settings and workspace (catalog.json, guides, lib, workspace)
│   ├── pages/           Route pages
│   ├── services/        Browser services (solidityCompiler, translation, marketData, community, ...)
│   ├── stores/          Zustand stores (accessibility, i18n, theme, wallet)
│   ├── hooks/           React hooks
│   ├── examples/        Example projects
│   └── utils/           Helpers and the contract template library
├── worker/              Cloudflare Worker: /api/* (translation, contract generation, assistant), route table, per-route head, 404
├── scripts/             Catalog, sitemap and id-list generators
├── server/              Optional self-hosted Express backend
├── tests/               Vitest tests
├── docs/                Documentation
├── public/              Static assets
└── wrangler.jsonc       Cloudflare Workers configuration
```

## Tech stack

| Area | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 7 |
| Styling | Tailwind CSS |
| Editor | Monaco Editor |
| Compiler | solc (WebAssembly, in a Web Worker) |
| EVM | ethereumjs (in the browser) |
| Web3 | ethers v6, viem |
| State | Zustand |
| Hosting | Cloudflare Workers Static Assets, Workers AI, Workers KV |
| Testing | Vitest |

## Documentation

| Document | Description |
|---|---|
| [Getting Started](docs/GETTING_STARTED.md) | New to blockchain? Start here |
| [Quick Start](docs/QUICKSTART.md) | Run the project locally |
| [IDE Guide](docs/IDE_GUIDE.md) | Every development environment and its URL |
| [Sandbox Guide](docs/SANDBOX_GUIDE.md) | Sandbox features |
| [Innovation Lab](docs/INNOVATION_LAB.md) | Concept demos (rule-based checks and simulations) |
| [Playgrounds](docs/PLAYGROUNDS.md) | All playground components |
| [Architecture](docs/ARCHITECTURE.md) | System design |
| [Design standards](docs/design-standards.md) | Tokens, type, layout and component rules for every page |
| [Backend API](docs/BACKEND_API.md) | The optional self-hosted backend |
| [Deployment](docs/DEPLOYMENT.md) | Other ways to host your own copy |
| [Cloudflare deploy](docs/deploy-cloudflare.md) | How the live site is built, deployed and rolled back |
| [Security](docs/SECURITY.md) | Security practices |
| [Accessibility](docs/ACCESSIBILITY.md) | Accessibility features and usage |

## FAQ

<details>
<summary><strong>What is Smart Contract Playground?</strong></summary>

A Solidity IDE that runs entirely in the browser. It compiles with the official solc compiler in a Web Worker, deploys to an in-browser EVM or to a network through your wallet, and adds templates, tutorials and AI contract generation. It is comparable to Remix in purpose and is not affiliated with it.

</details>

<details>
<summary><strong>Is it free? Do I need an API key?</strong></summary>

It is free to use and needs no account or key. AI generation runs on the site's own Cloudflare Workers AI allowance (6 requests per minute per visitor, about 100 a day shared), so it can pause until 00:00 UTC on a busy day. If you host your own copy you use your own Cloudflare account, and the free plan is enough ([deploy guide](docs/deploy-cloudflare.md)).

</details>

<details>
<summary><strong>Which AI does it use?</strong></summary>

Contract generation uses Cloudflare Workers AI with the `@cf/qwen/qwen2.5-coder-32b-instruct` model. Translations use `@cf/meta/llama-3.3-70b-instruct-fp8-fast`. The workspace assistant uses the same `qwen2.5-coder-32b-instruct` model, streamed through `/api/assistant`.

</details>

<details>
<summary><strong>Which networks can I deploy to?</strong></summary>

Two environments: the in-browser JavaScript VM (five funded test accounts) and an injected wallet such as MetaMask. With a wallet, the contract deploys to whichever EVM network the wallet is connected to. The site does not hold keys or choose the network for you.

</details>

<details>
<summary><strong>Do I need cryptocurrency or a wallet?</strong></summary>

No. The IDE's JavaScript VM simulates a blockchain in your browser. To deploy to a real network you need MetaMask and testnet ETH from a faucet, which is free.

</details>

<details>
<summary><strong>How do I deploy to a real network?</strong></summary>

1. Install [MetaMask](https://metamask.io).
2. Get testnet ETH from a Sepolia faucet.
3. Connect your wallet in the playground and choose the network.
4. Press **Deploy**.

</details>

<details>
<summary><strong>I'm getting errors. What do I do?</strong></summary>

1. Read the compiler message: it names the line and the problem.
2. Check that the selected compiler version matches your `pragma solidity` line.
3. See the [FAQ page](https://smart-contract-playground.nirholas.workers.dev/faq).
4. [Open an issue](https://github.com/nirholas/smart-contract-playground/issues) if you are still stuck.

</details>

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow and the accessible commit message format, and look for issues labeled [`good first issue`](https://github.com/nirholas/smart-contract-playground/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

## License

All rights reserved. See [LICENSE](LICENSE).

## Acknowledgments

- [Remix IDE](https://remix.ethereum.org) for inspiration
- [OpenZeppelin](https://openzeppelin.com) for contract standards
- The Solidity team for the browser compiler builds

## Star history

[![Star History Chart](https://api.star-history.com/svg?repos=nirholas/smart-contract-playground&type=Date)](https://www.star-history.com/#nirholas/smart-contract-playground&Date)

---

<p align="center">
  Built by <a href="https://github.com/nirholas"><b>nirholas</b></a> · <a href="https://x.com/nichxbt">@nichxbt</a>
</p>

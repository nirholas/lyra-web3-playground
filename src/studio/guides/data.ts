/**
 * Guided tours of real contracts in the catalog. Every step points at a range
 * of a file pinned to the catalog commit, located by the text of its first and
 * last lines, so the excerpt a reader sees is the code that compiles and
 * deploys in the workspace. tests/guides.test.ts checks every anchor against
 * the pinned file.
 */

export interface GuideQuestion {
  prompt: string;
  choices: string[];
  /** Index into `choices`. */
  answer: number;
  /** Shown once the reader has answered, right or wrong. */
  explain: string;
}

export interface GuideStep {
  title: string;
  /** Paragraphs. Backticks render as inline code. */
  body: string[];
  /** Project-relative path of the file the step reads. */
  file: string;
  /** The excerpt runs from the first line containing `from` to the next line containing `to` (inclusive). */
  from: string;
  to: string;
  question: GuideQuestion;
}

export interface Guide {
  id: string;
  /** Catalog project the guide reads and opens. */
  projectId: string;
  title: string;
  summary: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  minutes: number;
  concepts: string[];
  steps: GuideStep[];
}

export const GUIDES: Guide[] = [
  {
    id: 'fee-ramp-hook',
    projectId: 'anti-snipe-ramp',
    title: 'Your first Uniswap v4 hook: a launch fee that decays',
    summary:
      'Read a complete hook top to bottom: per-pool configuration, the afterInitialize callback, a dynamic fee and the arithmetic that keeps it safe.',
    level: 'Beginner',
    minutes: 12,
    concepts: ['Hook callbacks', 'Dynamic fees', 'Per-pool config', 'Custom errors'],
    steps: [
      {
        title: 'Configuration is fixed before the pool exists',
        body: [
          'A v4 hook is one contract that serves many pools. Anything that differs between pools lives in a mapping keyed by `PoolId`, which is the hash of the pool key.',
          'This hook stores four numbers per pool. Fees are in hundredths of a basis point, so `500_000` means 50 percent. The comment on each field is the spec; read it before reading the logic.',
        ],
        file: 'src/hooks/AntiSnipeRampHook.sol',
        from: 'struct Config {',
        to: 'mapping(PoolId => uint64) public openedAt;',
        question: {
          prompt: 'A pool sets startFee to 30_000. What fee is that?',
          choices: ['30 percent', '3 percent', '0.3 percent', '0.03 percent'],
          answer: 1,
          explain: 'Fees are in hundredths of a bip: 1_000_000 is 100 percent, so 30_000 is 3 percent.',
        },
      },
      {
        title: 'configure() validates once and never again',
        body: [
          '`configure` can be called by anyone, but only for a pool that has not been initialized yet (`_requireUninitialized`). After that the parameters are final, which is why there is no owner and no setter.',
          'Look at the revert condition. A zero-length ramp would divide by zero later, and an `endFee` above `startFee` would ramp the fee upward, so both are rejected with the custom error `InvalidConfig()`.',
        ],
        file: 'src/hooks/AntiSnipeRampHook.sol',
        from: 'function configure(PoolKey calldata key, Config calldata cfg) external {',
        to: 'emit PoolConfigured(id, cfg.startFee',
        question: {
          prompt: 'Why can configure() be permissionless without letting an attacker change a live pool?',
          choices: [
            'It checks msg.sender against an owner',
            'It only accepts pools that are not initialized yet, and initialization requires a config',
            'It is protected by a reentrancy guard',
            'The PoolManager filters the call',
          ],
          answer: 1,
          explain:
            '_requireUninitialized rejects live pools, and _afterInitialize reverts PoolNotConfigured when no config exists, so the first configuration is the only one.',
        },
      },
      {
        title: 'afterInitialize starts the clock',
        body: [
          'The PoolManager calls a hook at fixed points in a pool\'s life. `afterInitialize` runs once, when the pool is created, and this hook uses it for two things: refusing pools nobody configured, and recording `openedAt`.',
          'The ramp is measured from this timestamp, so the hook needs no keeper and no transaction to start it.',
        ],
        file: 'src/hooks/AntiSnipeRampHook.sol',
        from: 'function _afterInitialize(address sender, PoolKey calldata key',
        to: 'return super._afterInitialize(sender, key, sqrtPriceX96, tick);',
        question: {
          prompt: 'What happens if someone initializes a pool with this hook but never called configure()?',
          choices: [
            'The pool opens with a zero fee',
            'Initialization reverts with PoolNotConfigured',
            'The pool opens with the default fee tier',
            'The ramp starts at the maximum fee',
          ],
          answer: 1,
          explain: 'rampSeconds is zero for an unconfigured pool, and _afterInitialize reverts PoolNotConfigured.',
        },
      },
      {
        title: 'The fee is computed on every swap',
        body: [
          '`_getFee` is called before each swap and returns the LP fee for that swap. During the ramp it also enforces a size cap, measured on `amountSpecified`, which is negative for exact-input swaps, so the code takes the absolute value.',
          'Notice what the cap is not: it is not per address. The comment at the top of the contract explains why. A hook sees the router, not the person, so a per-address limit would only limit routers.',
        ],
        file: 'src/hooks/AntiSnipeRampHook.sol',
        from: 'function _getFee(address, PoolKey calldata key, SwapParams calldata params, bytes calldata)',
        to: 'return fee;',
        question: {
          prompt: 'An exact-input swap of 1,000 tokens has amountSpecified = -1000. The cap is 500. What happens?',
          choices: [
            'The swap passes because -1000 is below 500',
            'The swap reverts SwapTooLargeDuringRamp(1000, 500)',
            'The swap is reduced to 500',
            'The swap pays startFee instead',
          ],
          answer: 1,
          explain: 'The hook takes the absolute value (1000), compares it to maxSwapDuringRamp, and reverts with both numbers.',
        },
      },
      {
        title: 'Linear decay without overflow',
        body: [
          'The decay is `startFee - (startFee - endFee) * elapsed / rampSeconds`. `FeeMath.mulDiv` does the multiply and divide at full precision, and the cast back to `uint24` is safe because `elapsed < rampSeconds` keeps the result below `startFee`.',
          'Open the project, press Build, then Deploy. The deploy panel mines a CREATE2 salt so the hook address carries the permission bits this contract declares.',
        ],
        file: 'src/hooks/AntiSnipeRampHook.sol',
        from: 'function _feeAt(Config memory cfg, uint256 elapsed) private pure returns (uint24) {',
        to: 'return uint24(uint256(cfg.startFee) - shed);',
        question: {
          prompt: 'startFee 100_000, endFee 3_000, rampSeconds 600. What is the fee 300 seconds in?',
          choices: ['51_500', '48_500', '50_000', '3_000'],
          answer: 0,
          explain: 'shed = 97_000 * 300 / 600 = 48_500, so the fee is 100_000 - 48_500 = 51_500.',
        },
      },
    ],
  },
  {
    id: 'circuit-breaker-hook',
    projectId: 'circuit-breaker',
    title: 'Before and after: halting a pool on a limit move',
    summary:
      'Use beforeSwap and afterSwap together, declare hook permissions, and read pool state through StateLibrary. A halt with no admin key.',
    level: 'Intermediate',
    minutes: 15,
    concepts: ['Hook permissions', 'beforeSwap', 'afterSwap', 'StateLibrary', 'Ticks'],
    steps: [
      {
        title: 'Three pieces of state per pool',
        body: [
          'The hook keeps a config, a reference price (a tick and when it was taken), and a halt deadline. `haltedUntil` of zero means the pool was never halted.',
          'One tick is one basis point of price, so `maxTickMove = 500` is roughly a five percent move.',
        ],
        file: 'src/hooks/CircuitBreakerHook.sol',
        from: 'struct Config {',
        to: 'mapping(PoolId => uint64) public haltedUntil;',
        question: {
          prompt: 'A pool should halt after a 2 percent move. What maxTickMove is that, roughly?',
          choices: ['2', '20', '200', '2_000'],
          answer: 2,
          explain: 'One tick is about one basis point, and 2 percent is 200 basis points.',
        },
      },
      {
        title: 'Permissions are encoded in the address',
        body: [
          '`getHookPermissions` lists the callbacks this hook implements. The PoolManager does not read this function when swapping; it reads the low bits of the hook\'s address. Deployment has to find an address whose bits match this list, which is what the playground\'s salt miner does.',
          'This hook asks for `afterInitialize`, `beforeSwap` and `afterSwap`, and nothing on liquidity. That is deliberate: liquidity can always leave.',
        ],
        file: 'src/hooks/CircuitBreakerHook.sol',
        from: 'function getHookPermissions() public pure override returns (Hooks.Permissions memory) {',
        to: '});',
        question: {
          prompt: 'Why does the deploy step mine a CREATE2 salt for this hook?',
          choices: [
            'To make the address shorter',
            'So the address bits match the permission flags the PoolManager checks',
            'To save gas on deployment',
            'Because hooks cannot use CREATE',
          ],
          answer: 1,
          explain: 'v4 reads callback permissions from the hook address. A salt is mined until the low 14 bits match getHookPermissions.',
        },
      },
      {
        title: 'beforeSwap: refuse during a halt, roll the window',
        body: [
          'Before every swap the hook checks the halt deadline and reverts with `PoolHalted(until)` if it has not passed. Otherwise, when the window has elapsed, it takes a fresh reference tick from `getSlot0`.',
          'It returns `ZERO_DELTA` and a zero fee override, meaning it does not touch the swap amounts or the fee.',
        ],
        file: 'src/hooks/CircuitBreakerHook.sol',
        from: 'function _beforeSwap(address, PoolKey calldata key, SwapParams calldata, bytes calldata)',
        to: 'return (this.beforeSwap.selector, BeforeSwapDeltaLibrary.ZERO_DELTA, 0);',
        question: {
          prompt: 'The halt ends at timestamp 1000. A swap arrives at exactly 1000. What happens?',
          choices: ['It reverts PoolHalted', 'It goes through', 'It waits one block', 'It pays a penalty fee'],
          answer: 1,
          explain: 'The check is block.timestamp < until, so at 1000 the halt has lifted.',
        },
      },
      {
        title: 'afterSwap: the breaching swap completes',
        body: [
          'After the swap the hook measures the distance from the reference tick and, past the limit, sets `haltedUntil` and emits `Tripped`. It does not revert.',
          'The header comment argues why: reverting would make the hook a price cap, which a trader defeats by splitting the move into smaller swaps. Halting after the fact buys time instead.',
        ],
        file: 'src/hooks/CircuitBreakerHook.sol',
        from: 'function _afterSwap(address, PoolKey calldata key, SwapParams calldata, BalanceDelta, bytes calldata)',
        to: 'return (this.afterSwap.selector, 0);',
        question: {
          prompt: 'A swap moves the price 800 ticks with maxTickMove 500. What does that swap do?',
          choices: [
            'It reverts',
            'It completes, and the next swap is refused until the cooldown ends',
            'It completes at a capped price',
            'It is partially filled up to 500 ticks',
          ],
          answer: 1,
          explain: 'afterSwap records the halt but lets the breaching swap finish; beforeSwap refuses the next one.',
        },
      },
    ],
  },
  {
    id: 'x402-payment-hook',
    projectId: 'x402-gate',
    title: 'Agent payments inside a swap with x402',
    summary:
      'Settle an EIP-3009 payment inside beforeSwap so payment and trade succeed or fail together. hookData, magic prefixes, and why receiveWithAuthorization.',
    level: 'Advanced',
    minutes: 18,
    concepts: ['hookData', 'EIP-3009', 'Atomic settlement', 'x402'],
    steps: [
      {
        title: 'Posted terms and the payment payload',
        body: [
          '`Terms` is what a pool posts once: the payment token, who gets paid, the price, and two fee tiers. `Payment` is the EIP-3009 authorization a client signs, carried in the swap\'s `hookData`.',
          '`to` is missing from `Payment` on purpose. It is always this hook, and letting the caller supply it would allow a payment signed for somewhere else to be presented here.',
        ],
        file: 'src/hooks/X402GateHook.sol',
        from: 'struct Terms {',
        to: 'bytes signature;',
        question: {
          prompt: 'Why does Payment have no `to` field?',
          choices: [
            'To save calldata',
            'The recipient is always the hook, and a caller-supplied recipient would accept payments signed for another address',
            'EIP-3009 does not have a recipient',
            'The PoolManager fills it in',
          ],
          answer: 1,
          explain: 'The hook passes address(this) as the recipient itself, so only an authorization signed to the hook can settle.',
        },
      },
      {
        title: 'configure(): every rule checked up front',
        body: [
          'Zero addresses, a zero price, and a "discount" that is not below the base fee are all rejected before anything is stored. Each failure has its own custom error with the offending values, which is what makes reverts debuggable in the console.',
        ],
        file: 'src/hooks/X402GateHook.sol',
        from: 'function configure(PoolKey calldata key, Terms calldata terms) external {',
        to: 'emit PoolConfigured(id, terms.asset',
        question: {
          prompt: 'baseFee 3_000 and discountedFee 3_000. What does configure() do?',
          choices: [
            'Stores the terms',
            'Reverts DiscountNotADiscount(3000, 3000)',
            'Reverts PriceRequired',
            'Sets the discount to zero',
          ],
          answer: 1,
          explain: 'The check is discountedFee >= baseFee, so equal tiers are rejected: paying would buy nothing.',
        },
      },
      {
        title: 'The 402 challenge is an eth_call',
        body: [
          'Over HTTP, a server answers 402 with a JSON body naming the price. Here `quote()` returns the same fields as a struct, so an agent discovers the price with one read against the pool it already meant to trade.',
          '`encodePayment` builds the `hookData`: a four-byte magic prefix followed by the ABI-encoded payment.',
        ],
        file: 'src/hooks/X402GateHook.sol',
        from: 'function quote(PoolId id) external view returns (PaymentRequirements memory) {',
        to: 'return bytes.concat(X402_PAYMENT_MAGIC, abi.encode(payment));',
        question: {
          prompt: 'What does an agent need to call to learn the price of a discounted swap?',
          choices: ['An HTTP endpoint', 'quote(poolId) on the hook', 'The PoolManager', 'A facilitator service'],
          answer: 1,
          explain: 'quote() returns scheme, network, amount, asset, recipient, resource and timeout, the fields of an x402 402 body.',
        },
      },
      {
        title: 'Settlement inside the fee callback',
        body: [
          'Swaps without the magic prefix pay the base fee and nothing else happens, so routers that put their own data in `hookData` still work.',
          'With a payment, the hook calls `receiveWithAuthorization`, which only the named recipient may submit. If anything fails (signature, nonce, balance) it reverts and takes the swap with it. If the swap fails later, the payment unwinds too. That atomicity is the point of doing this in a hook.',
        ],
        file: 'src/hooks/X402GateHook.sol',
        from: 'function _getFee(address, PoolKey calldata key, SwapParams calldata, bytes calldata hookData)',
        to: 'return terms.discountedFee;',
        question: {
          prompt: 'A router passes 64 bytes of its own hookData that do not start with the magic prefix. What happens?',
          choices: [
            'The swap reverts',
            'The swap pays baseFee and no payment is attempted',
            'The swap pays discountedFee',
            'The hook tries to decode it and reverts',
          ],
          answer: 1,
          explain: 'Unrecognised hookData is treated as "no payment offered", so the pool stays tradeable through any router.',
        },
      },
    ],
  },
  {
    id: 'escrow-state-machine',
    projectId: 'loxley',
    title: 'An escrow state machine with signed receipts',
    summary:
      'Lock a payment with a Permit2 witness, release or refund it on an EIP-712 receipt, and let anyone reclaim after a deadline. No owner, no pause.',
    level: 'Intermediate',
    minutes: 14,
    concepts: ['Enums as state', 'EIP-712', 'Permit2 witness', 'ReentrancyGuard'],
    steps: [
      {
        title: 'State is an enum on each lock',
        body: [
          'Every request id maps to one `Lock`. Its `status` moves from `None` to `Open`, then to exactly one of `Released`, `Refunded` or `Reclaimed`. Each function checks the status first, which is what makes double-spending a lock impossible.',
          'Amounts are `uint96` and deadlines `uint64`, so the struct packs into fewer storage slots.',
        ],
        file: 'src/LoxleyEscrow.sol',
        from: 'enum Status {',
        to: 'Status status;',
        question: {
          prompt: 'A lock was Released. Someone calls refund() with a valid rejected receipt. What happens?',
          choices: ['The payer is refunded', 'It reverts NotOpen', 'Both parties are paid', 'The fee is returned'],
          answer: 1,
          explain: '_requireOpenAttested reverts NotOpen unless the status is Open, so a lock settles exactly once.',
        },
      },
      {
        title: 'Constructor bounds the fee forever',
        body: [
          'The fee and its recipient are `immutable`, set once in the constructor. A fee above `MAX_FEE_BPS` (5 percent), or a fee with no recipient, is rejected, so a deployment cannot be misconfigured into burning fees to the zero address.',
        ],
        file: 'src/LoxleyEscrow.sol',
        from: 'constructor(address permit2_, uint256 feeBps_, address feeRecipient_)',
        to: 'feeRecipient = feeRecipient_;',
        question: {
          prompt: 'Deploying with feeBps 100 and feeRecipient address(0) does what?',
          choices: ['Deploys with no fee', 'Reverts InvalidFee', 'Burns fees', 'Sends fees to the deployer'],
          answer: 1,
          explain: 'feeBps_ > 0 && feeRecipient_ == address(0) reverts InvalidFee.',
        },
      },
      {
        title: 'open(): checks, effects, then the transfer',
        body: [
          'Inputs are validated, the lock is written, and only then does Permit2 pull the tokens. Writing state before the external call (checks, effects, interactions) plus `nonReentrant` means a malicious token cannot re-enter and open the same request twice.',
          'The witness hash binds the payee, attestor, deadline and schema into the payer\'s signature, so a facilitator cannot change the terms it was given.',
        ],
        file: 'src/LoxleyEscrow.sol',
        from: 'function open(',
        to: 'PERMIT2.permitWitnessTransferFrom(',
        question: {
          prompt: 'Why is the lock written before calling Permit2?',
          choices: [
            'Permit2 reads the lock',
            'Checks-effects-interactions: state is final before any external call can re-enter',
            'It is cheaper',
            'Solidity requires it',
          ],
          answer: 1,
          explain: 'Updating state first means a reentrant call sees the request as existing and reverts RequestExists.',
        },
      },
      {
        title: 'Release, refund, or reclaim',
        body: [
          'An attestor signs an EIP-712 `Receipt`. `release` needs `accepted = true`, `refund` needs `accepted = false`, and both verify the signature with `SignatureChecker`, which also accepts smart-contract wallets.',
          'If the attestor never signs, `reclaim` lets anyone return the funds to the payer once the deadline passes. Silence costs the payer nothing.',
        ],
        file: 'src/LoxleyEscrow.sol',
        from: 'function release(Receipt calldata receipt, bytes calldata attestorSignature) external nonReentrant {',
        to: 'emit Reclaimed(requestId, lock.payer, lock.amount);',
        question: {
          prompt: 'The deadline passed and no receipt exists. Who can call reclaim()?',
          choices: ['Only the payer', 'Only the attestor', 'Anyone, and the funds go to the payer', 'Nobody'],
          answer: 2,
          explain: 'reclaim has no caller check because the destination is fixed: the funds can only go back to the payer.',
        },
      },
    ],
  },
];

export function getGuide(id: string): Guide | undefined {
  return GUIDES.find((g) => g.id === id);
}

/**
 * Locate a step's excerpt in a file. Returns 1-based inclusive line numbers,
 * or null when the anchors are not in the file.
 */
export function locateExcerpt(content: string, from: string, to: string): { start: number; end: number } | null {
  const lines = content.split('\n');
  const start = lines.findIndex((line) => line.includes(from));
  if (start < 0) return null;
  const end = lines.findIndex((line, i) => i >= start && line.includes(to));
  if (end < 0) return null;
  return { start: start + 1, end: end + 1 };
}

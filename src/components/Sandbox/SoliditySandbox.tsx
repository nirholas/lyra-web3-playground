/**
 * ✨ built by nich
 * 🌐 GitHub: github.com/nirholas
 * 💫 Making the digital world a better place 🌐
 */

import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import Editor, { type OnMount } from '@monaco-editor/react';
import {
  BrowserProvider,
  ContractFactory,
  FunctionFragment,
  Interface,
  formatEther,
  isError,
  parseUnits,
  type InterfaceAbi,
  type JsonRpcSigner,
} from 'ethers';
import { useThemeStore } from '@/stores/themeStore';
import { useWalletStore } from '@/stores/walletStore';
import ShareModal from './ShareModal';
import WalletConnect from '@/components/WalletConnect';
import TemplateSelector from '@/components/Playground/TemplateSelector';
import { contractTemplates, type ContractTemplate } from '@/utils/contractTemplates';
import {
  SolidityCompiler,
  isAbiFunction,
  type AbiFunction,
  type AbiItem,
  type AbiParameter,
  type CompileError,
  type CompiledContract,
} from '@/services/solidityCompiler';
import type { BrowserEvm } from '@/services/browserEvm';
import {
  AbiArgumentError,
  decodeRevert,
  formatResult,
  parseAbiArguments,
  positionOfByteOffset,
  toDisplayValue,
} from '@/utils/abiArgs';
import { getErrorMessage } from '@/utils/errors';
import { clearIdeHandoff, peekIdeHandoff } from '@/utils/ideHandoff';
import type { MonacoEditor } from '@/types/monaco';
import {
  Play,
  Rocket,
  FileCode,
  Maximize2,
  Minimize2,
  Plus,
  X,
  Copy,
  Code2,
  Terminal,
  Trash2,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Send,
  Eye,
  Box,
  Activity,
  Share2,
  Home,
  BookOpen,
  Wallet,
  Cpu,
  Coins,
} from 'lucide-react';
import { cn } from '@/utils/helpers';

// =============================================================================
// TYPES
// =============================================================================

interface ContractFile {
  id: string;
  name: string;
  content: string;
}

interface CompilerMessage {
  severity: 'error' | 'warning';
  message: string;
  formattedMessage?: string;
  file?: string;
  line?: number;
  column?: number;
  endLine?: number;
  endColumn?: number;
}

interface CompilationResult {
  success: boolean;
  fileName: string;
  errors: CompilerMessage[];
  warnings: CompilerMessage[];
  contracts: CompiledContract[];
  compileTime: number;
  compilerVersion?: string;
}

type ActivePanel = 'compile' | 'deploy' | 'contracts' | 'transactions';

const PANEL_TABS: { id: ActivePanel; icon: typeof Code2; label: string }[] = [
  { id: 'compile', icon: Code2, label: 'Compile' },
  { id: 'deploy', icon: Rocket, label: 'Deploy' },
  { id: 'contracts', icon: Box, label: 'Contracts' },
  { id: 'transactions', icon: Activity, label: 'TX' },
];

const VALUE_UNITS = ['wei', 'gwei', 'ether'] as const;
type ValueUnit = (typeof VALUE_UNITS)[number];

function parseValueUnit(raw: string, fallback: ValueUnit): ValueUnit {
  return VALUE_UNITS.find((unit) => unit === raw) ?? fallback;
}

type Environment = 'vm' | 'injected';

const ENVIRONMENTS: { id: Environment; name: string; description: string }[] = [
  {
    id: 'vm',
    name: 'JavaScript VM',
    description:
      'A real EVM running in this tab with five funded test accounts. No wallet or test ETH needed. State resets when you reload.',
  },
  {
    id: 'injected',
    name: 'Browser wallet',
    description:
      'Deploy through MetaMask or another browser wallet, to whichever network it is connected to. Use a testnet such as Sepolia while learning.',
  },
];

interface DeployedContract {
  id: string;
  name: string;
  address: string;
  abi: AbiItem[];
  deployedAt: Date;
  environment: Environment;
  /** 'vm' for the in-browser EVM, otherwise the wallet chain id. */
  chainId: string;
  networkName: string;
  txHash: string;
}

interface Transaction {
  id: string;
  type: 'deploy' | 'call' | 'send';
  contractName?: string;
  functionName?: string;
  networkName: string;
  from: string;
  to?: string;
  value: string;
  gasUsed: string;
  status: 'success' | 'failed';
  timestamp: Date;
  txHash?: string;
  result?: string;
  error?: string;
}

interface VmAccountView {
  address: string;
  balance: string;
}

interface WalletState {
  address: string;
  chainId: bigint;
  networkName: string;
  balance: string;
}

/** Contract size limit from EIP-170. Larger runtime code cannot be deployed. */
const MAX_RUNTIME_BYTES = 24_576;
/** Templates this IDE can compile. The Solana (Rust) ones belong to other editors. */
const SOLIDITY_TEMPLATE_COUNT = contractTemplates.filter((t) => t.blockchain !== 'solana').length;
const NO_WALLET_MESSAGE =
  'No browser wallet found. Install MetaMask or another wallet extension, or switch to the JavaScript VM.';

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const shortAddress = (address: string) => `${address.slice(0, 8)}...${address.slice(-6)}`;
const byteLength = (hex: string) => Math.max(0, (hex.length - 2) / 2);
const argKey = (param: Pick<AbiParameter, 'name'>, index: number) => param.name || `arg${index}`;
const isDeployable = (contract: CompiledContract) => contract.bytecode.length > 2;

function networkLabel(name: string, chainId: bigint): string {
  if (name === 'mainnet' || chainId === 1n) return 'Ethereum Mainnet';
  if (name && name !== 'unknown') return name.charAt(0).toUpperCase() + name.slice(1);
  return `Chain ${chainId}`;
}

function formatEtherShort(value: string): string {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: 4 }) : value;
}

function formatArgs(args: unknown[]): string {
  return args.map((arg) => JSON.stringify(toDisplayValue(arg))).join(', ');
}

/** A readable message for a failed wallet request or transaction. */
function describeWalletError(error: unknown, abi?: InterfaceAbi): string {
  if (error instanceof AbiArgumentError) return error.message;
  if (isError(error, 'ACTION_REJECTED')) return 'You rejected the request in your wallet.';
  if (isError(error, 'INSUFFICIENT_FUNDS')) {
    return 'Your wallet does not have enough ETH to pay for this transaction and its gas.';
  }
  if (isError(error, 'CALL_EXCEPTION')) {
    if (error.data && error.data !== '0x') return decodeRevert(error.data, abi);
    if (error.reason) return `reverted: ${error.reason}`;
    return error.shortMessage;
  }
  if (error && typeof error === 'object' && 'shortMessage' in error && typeof error.shortMessage === 'string') {
    return error.shortMessage;
  }
  return getErrorMessage(error);
}

// =============================================================================
// DEFAULT CONTRACT
// =============================================================================

const DEFAULT_CONTRACT = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * ════════════════════════════════════════════════════════════════════════════════
 * 🏦 DeFi Staking Vault - Learn Solidity with a Real DeFi Contract
 * ════════════════════════════════════════════════════════════════════════════════
 * 
 * This contract demonstrates key DeFi concepts:
 * - Depositing and withdrawing ETH
 * - Earning yield based on time staked
 * - Tracking user balances with mappings
 * - Secure withdrawal patterns
 * - Events for off-chain tracking
 * 
 * Try these interactions (on the JavaScript VM, with free play ETH):
 * 1. Call deposit() with a value of at least 0.01 ether
 * 2. Wait a bit, then call calculateRewards(yourAddress) to see earned yield
 * 3. From the deploying account, call fundVault() with some ETH so the
 *    vault can pay rewards
 * 4. Call withdraw() to get your ETH + rewards back
 */

contract StakingVault {
    // ═══════════════════════════════════════════════════════════════════════════
    // STATE VARIABLES
    // ═══════════════════════════════════════════════════════════════════════════
    
    /// @notice Contract owner (deployer)
    address public owner;
    
    /// @notice Annual Percentage Yield (in basis points, e.g., 1000 = 10%)
    uint256 public constant APY_BPS = 1000; // 10% APY
    
    /// @notice Minimum deposit amount
    uint256 public constant MIN_DEPOSIT = 0.01 ether;
    
    /// @notice Total ETH deposited in the vault
    uint256 public totalDeposits;
    
    /// @notice Total rewards distributed
    uint256 public totalRewardsDistributed;
    
    /// @notice Tracks each user's stake info
    struct Stake {
        uint256 amount;        // Amount of ETH staked
        uint256 timestamp;     // When they staked
        uint256 rewardsClaimed; // Total rewards claimed
    }
    
    /// @notice User address => Stake info
    mapping(address => Stake) public stakes;
    
    // ═══════════════════════════════════════════════════════════════════════════
    // EVENTS - Emit these to track activity off-chain
    // ═══════════════════════════════════════════════════════════════════════════
    
    event Deposited(address indexed user, uint256 amount, uint256 timestamp);
    event Withdrawn(address indexed user, uint256 amount, uint256 rewards);
    event RewardsClaimed(address indexed user, uint256 rewards);
    event VaultFunded(address indexed funder, uint256 amount);
    
    // ═══════════════════════════════════════════════════════════════════════════
    // MODIFIERS
    // ═══════════════════════════════════════════════════════════════════════════
    
    modifier onlyOwner() {
        require(msg.sender == owner, "Not authorized");
        _;
    }
    
    modifier hasStake() {
        require(stakes[msg.sender].amount > 0, "No active stake");
        _;
    }
    
    // ═══════════════════════════════════════════════════════════════════════════
    // CONSTRUCTOR
    // ═══════════════════════════════════════════════════════════════════════════
    
    constructor() {
        owner = msg.sender;
    }
    
    // ═══════════════════════════════════════════════════════════════════════════
    // MAIN FUNCTIONS
    // ═══════════════════════════════════════════════════════════════════════════
    
    /**
     * @notice Deposit ETH to start earning yield
     * @dev Creates or adds to existing stake
     */
    function deposit() external payable {
        require(msg.value >= MIN_DEPOSIT, "Below minimum deposit");
        
        Stake storage userStake = stakes[msg.sender];
        
        // If user already has a stake, claim pending rewards first
        if (userStake.amount > 0) {
            uint256 pendingRewards = calculateRewards(msg.sender);
            if (pendingRewards > 0) {
                _claimRewards(msg.sender, pendingRewards);
            }
        }
        
        // Update stake
        userStake.amount += msg.value;
        userStake.timestamp = block.timestamp;
        totalDeposits += msg.value;
        
        emit Deposited(msg.sender, msg.value, block.timestamp);
    }
    
    /**
     * @notice Withdraw all staked ETH plus earned rewards
     */
    function withdraw() external hasStake {
        Stake storage userStake = stakes[msg.sender];
        
        uint256 amount = userStake.amount;
        uint256 rewards = calculateRewards(msg.sender);
        uint256 totalPayout = amount + rewards;
        
        // Check vault has enough balance for rewards
        require(address(this).balance >= totalPayout, "Insufficient vault balance");
        
        // Reset user's stake (before transfer to prevent reentrancy)
        userStake.amount = 0;
        userStake.timestamp = 0;
        userStake.rewardsClaimed += rewards;
        
        totalDeposits -= amount;
        totalRewardsDistributed += rewards;
        
        // Transfer ETH to user
        (bool success, ) = payable(msg.sender).call{value: totalPayout}("");
        require(success, "Transfer failed");
        
        emit Withdrawn(msg.sender, amount, rewards);
    }
    
    /**
     * @notice Claim only rewards without withdrawing stake
     */
    function claimRewards() external hasStake {
        uint256 rewards = calculateRewards(msg.sender);
        require(rewards > 0, "No rewards to claim");
        require(address(this).balance >= rewards, "Insufficient vault balance");
        
        _claimRewards(msg.sender, rewards);
        
        // Reset timestamp to start new reward period
        stakes[msg.sender].timestamp = block.timestamp;
    }
    
    // ═══════════════════════════════════════════════════════════════════════════
    // VIEW FUNCTIONS
    // ═══════════════════════════════════════════════════════════════════════════
    
    /**
     * @notice Calculate pending rewards for a user
     * @param user The user's address
     * @return rewards The amount of ETH rewards earned
     */
    function calculateRewards(address user) public view returns (uint256) {
        Stake memory userStake = stakes[user];
        if (userStake.amount == 0) return 0;
        
        // Time staked in seconds
        uint256 timeStaked = block.timestamp - userStake.timestamp;
        
        // Calculate rewards: (amount * APY * time) / (365 days * 10000)
        // 10000 because APY is in basis points
        uint256 rewards = (userStake.amount * APY_BPS * timeStaked) / (365 days * 10000);
        
        return rewards;
    }
    
    /**
     * @notice Get user's current stake info
     * @param user The user's address
     */
    function getStakeInfo(address user) external view returns (
        uint256 stakedAmount,
        uint256 pendingRewards,
        uint256 stakedSince,
        uint256 totalClaimed
    ) {
        Stake memory userStake = stakes[user];
        return (
            userStake.amount,
            calculateRewards(user),
            userStake.timestamp,
            userStake.rewardsClaimed
        );
    }
    
    /**
     * @notice Get vault statistics
     */
    function getVaultStats() external view returns (
        uint256 _totalDeposits,
        uint256 _totalRewards,
        uint256 _vaultBalance,
        uint256 _apy
    ) {
        return (
            totalDeposits,
            totalRewardsDistributed,
            address(this).balance,
            APY_BPS
        );
    }
    
    // ═══════════════════════════════════════════════════════════════════════════
    // INTERNAL FUNCTIONS
    // ═══════════════════════════════════════════════════════════════════════════
    
    function _claimRewards(address user, uint256 rewards) internal {
        stakes[user].rewardsClaimed += rewards;
        totalRewardsDistributed += rewards;
        
        (bool success, ) = payable(user).call{value: rewards}("");
        require(success, "Reward transfer failed");
        
        emit RewardsClaimed(user, rewards);
    }
    
    // ═══════════════════════════════════════════════════════════════════════════
    // OWNER FUNCTIONS
    // ═══════════════════════════════════════════════════════════════════════════
    
    /**
     * @notice Owner can fund the vault for reward payouts
     */
    function fundVault() external payable onlyOwner {
        require(msg.value > 0, "Must send ETH");
        emit VaultFunded(msg.sender, msg.value);
    }
    
    /**
     * @notice Receive ETH sent directly to contract
     */
    receive() external payable {
        emit VaultFunded(msg.sender, msg.value);
    }
}`;

// =============================================================================
// COMPONENT
// =============================================================================

export default function SoliditySandbox() {
  // ---------------------------------------------------------------------------
  // STATE
  // ---------------------------------------------------------------------------

  const { mode: appTheme } = useThemeStore();
  // A contract handed over from the AI playground opens instead of the default example.
  const [handoff] = useState(peekIdeHandoff);
  const [files, setFiles] = useState<ContractFile[]>(() => [
    handoff
      ? { id: 'main', name: handoff.name, content: handoff.content }
      : { id: 'main', name: 'StakingVault.sol', content: DEFAULT_CONTRACT },
  ]);
  useEffect(() => {
    if (handoff) clearIdeHandoff();
  }, [handoff]);
  const [activeFileId, setActiveFileId] = useState('main');
  const [openTabs, setOpenTabs] = useState<string[]>(['main']);

  const [solcVersions, setSolcVersions] = useState<string[]>([]);
  const [solcVersion, setSolcVersion] = useState('auto');
  const [isCompiling, setIsCompiling] = useState(false);
  const [compilationResult, setCompilationResult] = useState<CompilationResult | null>(null);

  const [environment, setEnvironment] = useState<Environment>('vm');
  const [vmAccounts, setVmAccounts] = useState<VmAccountView[] | null>(null);
  const [vmError, setVmError] = useState<string | null>(null);
  const [selectedAccount, setSelectedAccount] = useState('');
  const [wallet, setWallet] = useState<WalletState | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [isConnectingWallet, setIsConnectingWallet] = useState(false);
  const [gasLimit, setGasLimit] = useState('3000000');
  const [value, setValue] = useState('0');
  const [valueUnit, setValueUnit] = useState<ValueUnit>('wei');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [deployedContracts, setDeployedContracts] = useState<DeployedContract[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const [activePanel, setActivePanel] = useState<ActivePanel>('compile');
  const [showConsole, setShowConsole] = useState(true);
  const [showSidebar] = useState(true);
  const [consoleMessages, setConsoleMessages] = useState<Array<{
    id: string;
    type: 'log' | 'error' | 'warn' | 'info';
    message: string;
    timestamp: Date;
  }>>([]);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [splitPosition] = useState(60);
  const [expandedContracts, setExpandedContracts] = useState<Set<string>>(new Set());
  const [functionInputs, setFunctionInputs] = useState<Record<string, Record<string, Record<string, string>>>>({});
  const [constructorInputs, setConstructorInputs] = useState<Record<string, Record<string, string>>>({});
  const [showShareModal, setShowShareModal] = useState(false);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [showTemplateSelector, setShowTemplateSelector] = useState(false);

  const { address, isConnected } = useWalletStore();
  const editorRef = useRef<MonacoEditor | null>(null);
  const monacoRef = useRef<Parameters<OnMount>[1] | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const evmRef = useRef<Promise<BrowserEvm> | null>(null);
  const consoleEndRef = useRef<HTMLDivElement>(null);

  // ---------------------------------------------------------------------------
  // COMPUTED
  // ---------------------------------------------------------------------------

  const activeFile = files.find(f => f.id === activeFileId);
  const compiledContracts = compilationResult?.contracts || [];
  const deployableContracts = compiledContracts.filter(isDeployable);
  const environmentInfo = ENVIRONMENTS.find((e) => e.id === environment) ?? ENVIRONMENTS[0];
  const environmentReady = environment === 'vm' ? vmAccounts !== null : wallet !== null;
  const environmentLabel =
    environment === 'vm' ? 'JavaScript VM' : wallet ? wallet.networkName : 'Browser wallet (not connected)';

  // ---------------------------------------------------------------------------
  // HANDLERS
  // ---------------------------------------------------------------------------

  const log = useCallback((type: 'log' | 'error' | 'warn' | 'info', message: string) => {
    setConsoleMessages(prev => [...prev, {
      id: newId(),
      type,
      message,
      timestamp: new Date()
    }]);
  }, []);

  const compiler = useMemo(
    () =>
      new SolidityCompiler({
        onProgress: (message) => {
          if (/^Loading Solidity compiler|loaded successfully|^Resolving import:/.test(message)) {
            log('info', message);
          }
        },
      }),
    [log]
  );

  useEffect(() => {
    let cancelled = false;
    compiler.getVersions().then((versions) => {
      if (cancelled) return;
      setSolcVersions(
        versions
          .map((v) => v.version)
          .filter((v) => /^0\.(6|7|8|9)\.|^[1-9]/.test(v))
          .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      );
    });
    return () => {
      cancelled = true;
    };
  }, [compiler]);

  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ block: 'end' });
  }, [consoleMessages]);

  /** The in-browser EVM, loaded on first use so the main bundle stays small. */
  const getEvm = useCallback((): Promise<BrowserEvm> => {
    evmRef.current ??= import('@/services/browserEvm')
      .then(async ({ BrowserEvm }) => {
        const evm = new BrowserEvm(5);
        await evm.init();
        return evm;
      })
      .catch((error: unknown) => {
        evmRef.current = null;
        throw error;
      });
    return evmRef.current;
  }, []);

  const refreshVmAccounts = useCallback(async () => {
    const evm = await getEvm();
    const list = await Promise.all(
      evm.accounts.map(async (account) => ({
        address: account.address,
        balance: await evm.getBalanceEther(account.address),
      }))
    );
    setVmAccounts(list);
    setVmError(null);
    setSelectedAccount((current) => current || list[0].address);
  }, [getEvm]);

  const startVm = useCallback(() => {
    setVmError(null);
    refreshVmAccounts().catch((error: unknown) => {
      setVmError(`The in-browser EVM could not start: ${getErrorMessage(error)}`);
    });
  }, [refreshVmAccounts]);

  useEffect(() => {
    startVm();
  }, [startVm]);

  const connectWallet = useCallback(async (): Promise<{ provider: BrowserProvider; signer: JsonRpcSigner; state: WalletState }> => {
    if (!window.ethereum) throw new Error(NO_WALLET_MESSAGE);
    const provider = new BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    const network = await provider.getNetwork();
    const signerAddress = await signer.getAddress();
    const state: WalletState = {
      address: signerAddress,
      chainId: network.chainId,
      networkName: networkLabel(network.name, network.chainId),
      balance: formatEther(await provider.getBalance(signerAddress)),
    };
    setWallet(state);
    setWalletError(null);
    return { provider, signer, state };
  }, []);

  const connectWalletFromUi = useCallback(async () => {
    setIsConnectingWallet(true);
    try {
      const { state } = await connectWallet();
      log('info', `Wallet connected: ${state.address} on ${state.networkName}`);
    } catch (error) {
      setWallet(null);
      setWalletError(describeWalletError(error));
    } finally {
      setIsConnectingWallet(false);
    }
  }, [connectWallet, log]);

  useEffect(() => {
    if (environment !== 'injected' || !window.ethereum) return;
    const ethereum = window.ethereum;
    const refresh = () => {
      connectWallet().catch((error: unknown) => {
        setWallet(null);
        setWalletError(describeWalletError(error));
      });
    };
    ethereum.on('accountsChanged', refresh);
    ethereum.on('chainChanged', refresh);
    return () => {
      ethereum.removeListener('accountsChanged', refresh);
      ethereum.removeListener('chainChanged', refresh);
    };
  }, [environment, connectWallet]);

  const selectEnvironment = (next: Environment) => {
    setEnvironment(next);
    if (next === 'injected' && !wallet) {
      if (window.ethereum) {
        void connectWalletFromUi();
      } else {
        setWalletError(NO_WALLET_MESSAGE);
      }
    }
  };

  const updateFile = (fileId: string, content: string) => {
    setFiles(prev => prev.map(f =>
      f.id === fileId ? { ...f, content } : f
    ));
  };

  const handleTemplateSelect = (template: ContractTemplate) => {
    const newFile: ContractFile = {
      id: newId(),
      name: `${template.name.replace(/[^a-zA-Z0-9]/g, '')}.sol`,
      content: template.code
    };

    setFiles(prev => [...prev, newFile]);
    setActiveFileId(newFile.id);
    setOpenTabs(prev => [...prev, newFile.id]);
    setShowTemplateSelector(false);
    log('info', `Loaded template: ${template.name}`);
  };

  const createNewFile = () => {
    const name = prompt('Enter contract file name (e.g., Token.sol):');
    if (!name) return;
    const baseName = name.replace(/\.sol$/, '');
    const contractName = baseName.replace(/[^a-zA-Z0-9_]/g, '') || 'MyContract';

    const newFile: ContractFile = {
      id: newId(),
      name: `${baseName}.sol`,
      content: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract ${contractName} {
    // Your code here
}`
    };

    setFiles(prev => [...prev, newFile]);
    setActiveFileId(newFile.id);
    setOpenTabs(prev => [...prev, newFile.id]);
  };

  const deleteFile = (fileId: string) => {
    if (files.length <= 1) return;
    if (!confirm('Delete this file?')) return;

    setFiles(prev => prev.filter(f => f.id !== fileId));
    setOpenTabs(prev => prev.filter(id => id !== fileId));

    if (activeFileId === fileId) {
      const remaining = files.filter(f => f.id !== fileId);
      setActiveFileId(remaining[0]?.id || '');
    }
  };

  const openFile = (fileId: string) => {
    setActiveFileId(fileId);
    if (!openTabs.includes(fileId)) {
      setOpenTabs(prev => [...prev, fileId]);
    }
  };

  const closeTab = (fileId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const newTabs = openTabs.filter(id => id !== fileId);
    setOpenTabs(newTabs);

    if (activeFileId === fileId && newTabs.length > 0) {
      setActiveFileId(newTabs[newTabs.length - 1]);
    }
  };

  const setEditorMarkers = useCallback((messages: CompilerMessage[], fileName: string | null) => {
    const monaco = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (!monaco || !model) return;
    for (const other of monaco.editor.getModels()) monaco.editor.setModelMarkers(other, 'solc', []);
    monaco.editor.setModelMarkers(
      model,
      'solc',
      messages
        .filter((m) => fileName && m.file === fileName && m.line !== undefined)
        .map((m) => ({
          severity: m.severity === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
          message: m.message,
          startLineNumber: m.line ?? 1,
          startColumn: m.column ?? 1,
          endLineNumber: m.endLine ?? m.line ?? 1,
          endColumn: m.endColumn ?? (m.column ?? 1) + 1,
        }))
    );
  }, []);

  // Markers belong to the last compiled file only, and are cleared everywhere
  // else so a fixed file never keeps an old error underline.
  useEffect(() => {
    setEditorMarkers(
      compilationResult ? [...compilationResult.errors, ...compilationResult.warnings] : [],
      compilationResult && compilationResult.fileName === activeFile?.name ? compilationResult.fileName : null
    );
  }, [activeFileId, activeFile?.name, compilationResult, setEditorMarkers]);

  const revealMessage = (message: CompilerMessage) => {
    if (!message.line || !message.file) return;
    const target = files.find((f) => f.name === message.file);
    if (target && target.id !== activeFileId) {
      openFile(target.id);
      return;
    }
    const editor = editorRef.current;
    if (!editor) return;
    editor.revealLineInCenter(message.line);
    editor.setPosition({ lineNumber: message.line, column: message.column ?? 1 });
    editor.focus();
  };

  /** Compile the active file. `liveSource` is the editor's text when it may be ahead of state (Ctrl+S). */
  const compile = async (liveSource?: string) => {
    if (!activeFile || isCompiling) return;
    const file = activeFile;
    const source = liveSource ?? file.content;
    if (source !== file.content) updateFile(file.id, source);
    const otherFiles = Object.fromEntries(files.filter((f) => f.id !== file.id).map((f) => [f.name, f.content]));

    setIsCompiling(true);
    setCompilationResult(null);
    log('info', `Compiling ${file.name}...`);
    const startTime = performance.now();

    const toMessage = (error: CompileError): CompilerMessage => {
      const location = error.sourceLocation;
      const content = location ? (location.file === file.name ? source : otherFiles[location.file]) : undefined;
      const message: CompilerMessage = {
        severity: error.type,
        message: error.message,
        formattedMessage: error.formattedMessage,
        file: location?.file,
      };
      if (location && content !== undefined && location.start >= 0) {
        const start = positionOfByteOffset(content, location.start);
        const end = positionOfByteOffset(content, Math.max(location.end, location.start + 1));
        Object.assign(message, { line: start.line, column: start.column, endLine: end.line, endColumn: end.column });
      }
      return message;
    };

    let result: CompilationResult;
    try {
      const output = await compiler.compile({
        source,
        filename: file.name,
        version: solcVersion === 'auto' ? undefined : solcVersion,
        files: otherFiles,
      });
      const errors = output.errors.map(toMessage);
      if (errors.length === 0 && output.contracts.length === 0) {
        errors.push({
          severity: 'error',
          message: 'No contract, library or interface found in this file. Add one and compile again.',
        });
      }
      result = {
        success: output.success,
        fileName: file.name,
        errors,
        warnings: output.warnings.map(toMessage),
        contracts: output.contracts,
        compileTime: Math.round(performance.now() - startTime),
        compilerVersion: output.compilerVersion,
      };
    } catch (error) {
      result = {
        success: false,
        fileName: file.name,
        errors: [
          {
            severity: 'error',
            message: `Could not load the Solidity compiler: ${getErrorMessage(error).replace(/\.$/, '')}. Check your connection and compile again.`,
          },
        ],
        warnings: [],
        contracts: [],
        compileTime: Math.round(performance.now() - startTime),
      };
    }

    setCompilationResult(result);
    setIsCompiling(false);

    if (result.success) {
      log('log', `✓ Compiled with solc ${result.compilerVersion} in ${result.compileTime}ms`);
      log('log', `  Contracts: ${result.contracts.map((c) => c.name).join(', ')}`);
    } else {
      setActivePanel('compile');
      log('error', `✗ Compilation failed with ${result.errors.length} error(s)`);
      result.errors.forEach((e) => log('error', e.formattedMessage?.trimEnd() ?? e.message));
    }
    result.warnings.forEach((w) => log('warn', w.formattedMessage?.trimEnd() ?? w.message));
  };

  // Monaco keeps the command registered at mount, so it calls through a ref to
  // always compile the current file.
  const compileRef = useRef(compile);
  compileRef.current = compile;

  const parseValue = (): bigint => {
    try {
      return parseUnits(value.trim() || '0', valueUnit);
    } catch {
      throw new AbiArgumentError(
        valueUnit === 'wei' ? 'VALUE must be a whole number of wei' : `VALUE must be a number of ${valueUnit}`
      );
    }
  };

  const parseGasLimit = (): bigint => {
    if (!/^\d+$/.test(gasLimit.trim()) || BigInt(gasLimit.trim()) < 21_000n) {
      throw new AbiArgumentError('GAS LIMIT must be a whole number of at least 21000');
    }
    return BigInt(gasLimit.trim());
  };

  const recordTransaction = (tx: Omit<Transaction, 'id' | 'timestamp'>) => {
    setTransactions((prev) => [{ ...tx, id: newId(), timestamp: new Date() }, ...prev]);
  };

  const logEvents = (logs: ReadonlyArray<{ topics: readonly string[]; data: string }>, abi: InterfaceAbi) => {
    const iface = new Interface(abi);
    for (const entry of logs) {
      try {
        const parsed = iface.parseLog({ topics: [...entry.topics], data: entry.data });
        if (!parsed) continue;
        const fields = parsed.fragment.inputs
          .map((input, i) => `${input.name || i}: ${JSON.stringify(toDisplayValue(parsed.args[i]))}`)
          .join(', ');
        log('log', `  event ${parsed.name}(${fields})`);
      } catch {
        // Logs from other contracts are not in this ABI.
      }
    }
  };

  const runAction = async (key: string, action: () => Promise<void>, abi?: InterfaceAbi) => {
    if (busyAction) return;
    setBusyAction(key);
    try {
      await action();
    } catch (error) {
      log('error', `✗ ${describeWalletError(error, abi)}`);
    } finally {
      setBusyAction(null);
    }
  };

  const valueLabel = (wei: bigint) => (wei === 0n ? '0' : `${formatEther(wei)} ETH`);

  const ensureWalletChain = (contract: DeployedContract, state: WalletState) => {
    if (String(state.chainId) !== contract.chainId) {
      throw new AbiArgumentError(
        `${contract.name} was deployed on ${contract.networkName}. Switch your wallet back to that network to use it.`
      );
    }
  };

  const deployContract = (contract: CompiledContract) => {
    const abi: InterfaceAbi = contract.abi;
    return runAction(`deploy:${contract.name}`, async () => {
      const ctor = contract.abi.find((item) => item.type === 'constructor');
      const args = parseAbiArguments(ctor?.inputs ?? [], constructorInputs[contract.name] ?? {});
      const valueWei = parseValue();
      if (valueWei > 0n && ctor?.stateMutability !== 'payable') {
        throw new AbiArgumentError(
          `The ${contract.name} constructor is not payable. Set VALUE to 0, or mark the constructor payable.`
        );
      }
      const argText = args.length > 0 ? `(${formatArgs(args)})` : '';

      if (environment === 'vm') {
        const evm = await getEvm();
        const gas = parseGasLimit();
        log('info', `Deploying ${contract.name}${argText} from ${shortAddress(selectedAccount)} on the JavaScript VM...`);
        const tx = await evm.deploy({ from: selectedAccount, abi, bytecode: contract.bytecode, args, value: valueWei, gasLimit: gas });
        recordTransaction({
          type: 'deploy',
          contractName: contract.name,
          networkName: 'JavaScript VM',
          from: selectedAccount,
          to: tx.contractAddress,
          value: valueLabel(valueWei),
          gasUsed: tx.gasUsed.toString(),
          status: tx.success ? 'success' : 'failed',
          txHash: tx.txHash,
          error: tx.error,
        });
        await refreshVmAccounts();
        if (!tx.success || !tx.contractAddress) {
          log('error', `✗ Deployment failed: ${tx.error ?? 'no contract was created'}`);
          return;
        }
        const deployed: DeployedContract = {
          id: newId(),
          name: contract.name,
          address: tx.contractAddress,
          abi: contract.abi,
          deployedAt: new Date(),
          environment: 'vm',
          chainId: 'vm',
          networkName: 'JavaScript VM',
          txHash: tx.txHash,
        };
        setDeployedContracts((prev) => [...prev, deployed]);
        setExpandedContracts((prev) => new Set([...prev, deployed.id]));
        log('log', `✓ ${contract.name} deployed at ${tx.contractAddress}`);
        log('log', `  tx ${tx.txHash}, gas used ${tx.gasUsed}`);
        logEvents(tx.logs, abi);
      } else {
        const { signer, state } = await connectWallet();
        if (
          state.chainId === 1n &&
          !confirm(`Deploy ${contract.name} to Ethereum Mainnet? This spends real ETH from ${state.address}.`)
        ) {
          log('warn', 'Deployment cancelled.');
          return;
        }
        log('info', `Deploying ${contract.name}${argText} to ${state.networkName}. Confirm in your wallet...`);
        const factory = new ContractFactory(abi, contract.bytecode, signer);
        const instance = await factory.deploy(...args, { value: valueWei });
        const sent = instance.deploymentTransaction();
        if (sent) log('info', `  Sent ${sent.hash}. Waiting for it to be mined...`);
        const receipt = sent ? await sent.wait() : null;
        const contractAddress = await instance.getAddress();
        recordTransaction({
          type: 'deploy',
          contractName: contract.name,
          networkName: state.networkName,
          from: state.address,
          to: contractAddress,
          value: valueLabel(valueWei),
          gasUsed: receipt ? receipt.gasUsed.toString() : 'unknown',
          status: 'success',
          txHash: sent?.hash,
        });
        const deployed: DeployedContract = {
          id: newId(),
          name: contract.name,
          address: contractAddress,
          abi: contract.abi,
          deployedAt: new Date(),
          environment: 'injected',
          chainId: String(state.chainId),
          networkName: state.networkName,
          txHash: sent?.hash ?? '',
        };
        setDeployedContracts((prev) => [...prev, deployed]);
        setExpandedContracts((prev) => new Set([...prev, deployed.id]));
        log('log', `✓ ${contract.name} deployed at ${contractAddress} on ${state.networkName}`);
        if (receipt) {
          log('log', `  tx ${receipt.hash}, gas used ${receipt.gasUsed}`);
          logEvents(receipt.logs, abi);
        }
        await connectWallet();
      }
      setActivePanel('contracts');
    }, abi);
  };

  const callContractFunction = (contract: DeployedContract, func: AbiFunction) => {
    const abi: InterfaceAbi = contract.abi;
    const fragment = FunctionFragment.from(func);
    const signature = fragment.format();
    const readOnly = fragment.constant;
    return runAction(`${contract.id}:${signature}`, async () => {
      const args = parseAbiArguments(func.inputs ?? [], functionInputs[contract.id]?.[signature] ?? {});
      const valueWei = readOnly ? 0n : parseValue();
      if (valueWei > 0n && !fragment.payable) {
        throw new AbiArgumentError(`${func.name} is not payable. Set VALUE to 0, or mark the function payable.`);
      }
      const label = `${contract.name}.${func.name}(${formatArgs(args)})`;

      if (contract.environment === 'vm') {
        const evm = await getEvm();
        log('info', `${readOnly ? 'Calling' : 'Sending'} ${label}...`);
        const out = await evm.invoke({
          from: selectedAccount,
          to: contract.address,
          abi,
          functionName: signature,
          args,
          value: valueWei,
          gasLimit: readOnly ? undefined : parseGasLimit(),
          readOnly,
        });
        const result = out.result ? formatResult(out.result) : undefined;
        recordTransaction({
          type: readOnly ? 'call' : 'send',
          contractName: contract.name,
          functionName: func.name,
          networkName: 'JavaScript VM',
          from: selectedAccount,
          to: contract.address,
          value: valueLabel(valueWei),
          gasUsed: String(out.tx?.gasUsed ?? out.call?.gasUsed ?? 0n),
          status: out.error ? 'failed' : 'success',
          txHash: out.tx?.txHash,
          result,
          error: out.error,
        });
        if (out.error) {
          log('error', `✗ ${label} ${out.error}`);
        } else {
          log('log', `✓ ${label}${result ? ` returned ${result}` : ''}`);
          if (out.tx) {
            log('log', `  tx ${out.tx.txHash}, gas used ${out.tx.gasUsed}`);
            logEvents(out.tx.logs, abi);
          }
        }
        if (!readOnly) await refreshVmAccounts();
        return;
      }

      const { provider, signer, state } = await connectWallet();
      ensureWalletChain(contract, state);
      const iface = new Interface(abi);
      if (readOnly) {
        log('info', `Calling ${label} on ${state.networkName}...`);
        const raw = await provider.call({ to: contract.address, from: state.address, data: iface.encodeFunctionData(fragment, args) });
        const result = formatResult(iface.decodeFunctionResult(fragment, raw));
        recordTransaction({
          type: 'call',
          contractName: contract.name,
          functionName: func.name,
          networkName: state.networkName,
          from: state.address,
          to: contract.address,
          value: '0',
          gasUsed: '0',
          status: 'success',
          result,
        });
        log('log', `✓ ${label}${result ? ` returned ${result}` : ''}`);
        return;
      }

      log('info', `Sending ${label} on ${state.networkName}. Confirm in your wallet...`);
      const sent = await signer.sendTransaction({
        to: contract.address,
        data: iface.encodeFunctionData(fragment, args),
        value: valueWei,
      });
      log('info', `  Sent ${sent.hash}. Waiting for it to be mined...`);
      const receipt = await sent.wait();
      recordTransaction({
        type: 'send',
        contractName: contract.name,
        functionName: func.name,
        networkName: state.networkName,
        from: state.address,
        to: contract.address,
        value: valueLabel(valueWei),
        gasUsed: receipt ? receipt.gasUsed.toString() : 'unknown',
        status: 'success',
        txHash: sent.hash,
      });
      log('log', `✓ ${label} mined${receipt ? ` in block ${receipt.blockNumber}, gas used ${receipt.gasUsed}` : ''}`);
      if (receipt) logEvents(receipt.logs, abi);
      await connectWallet();
    }, abi);
  };

  /** Send plain ether to a contract's receive() or payable fallback(). */
  const sendEther = (contract: DeployedContract) => {
    const abi: InterfaceAbi = contract.abi;
    return runAction(`${contract.id}:receive`, async () => {
      const valueWei = parseValue();
      if (valueWei === 0n) throw new AbiArgumentError('Set VALUE in the Deploy panel to the amount of ether to send.');
      const label = `${valueLabel(valueWei)} to ${contract.name}`;

      if (contract.environment === 'vm') {
        const evm = await getEvm();
        log('info', `Sending ${label}...`);
        const tx = await evm.sendTransaction({ from: selectedAccount, to: contract.address, data: '0x', value: valueWei, gasLimit: parseGasLimit(), abi });
        recordTransaction({
          type: 'send',
          contractName: contract.name,
          functionName: 'receive',
          networkName: 'JavaScript VM',
          from: selectedAccount,
          to: contract.address,
          value: valueLabel(valueWei),
          gasUsed: tx.gasUsed.toString(),
          status: tx.success ? 'success' : 'failed',
          txHash: tx.txHash,
          error: tx.error,
        });
        if (tx.success) {
          log('log', `✓ Sent ${label}`);
          logEvents(tx.logs, abi);
        } else {
          log('error', `✗ Sending ${label} failed: ${tx.error}`);
        }
        await refreshVmAccounts();
        return;
      }

      const { signer, state } = await connectWallet();
      ensureWalletChain(contract, state);
      log('info', `Sending ${label} on ${state.networkName}. Confirm in your wallet...`);
      const sent = await signer.sendTransaction({ to: contract.address, value: valueWei });
      const receipt = await sent.wait();
      recordTransaction({
        type: 'send',
        contractName: contract.name,
        functionName: 'receive',
        networkName: state.networkName,
        from: state.address,
        to: contract.address,
        value: valueLabel(valueWei),
        gasUsed: receipt ? receipt.gasUsed.toString() : 'unknown',
        status: 'success',
        txHash: sent.hash,
      });
      log('log', `✓ Sent ${label}`);
      if (receipt) logEvents(receipt.logs, abi);
      await connectWallet();
    }, abi);
  };

  const removeDeployedContract = (contractId: string) => {
    setDeployedContracts((prev) => prev.filter((c) => c.id !== contractId));
  };

  const handleEditorMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      void compileRef.current(editor.getValue());
    });
  };

  const toggleContractExpanded = (contractId: string) => {
    setExpandedContracts(prev => {
      const next = new Set(prev);
      if (next.has(contractId)) {
        next.delete(contractId);
      } else {
        next.add(contractId);
      }
      return next;
    });
  };

  const updateFunctionInput = (contractId: string, signature: string, inputKey: string, inputValue: string) => {
    setFunctionInputs(prev => ({
      ...prev,
      [contractId]: {
        ...(prev[contractId] || {}),
        [signature]: {
          ...(prev[contractId]?.[signature] || {}),
          [inputKey]: inputValue
        }
      }
    }));
  };

  const updateConstructorInput = (contractName: string, inputKey: string, inputValue: string) => {
    setConstructorInputs((prev) => ({
      ...prev,
      [contractName]: { ...(prev[contractName] || {}), [inputKey]: inputValue },
    }));
  };

  // ---------------------------------------------------------------------------
  // RENDER HELPERS
  // ---------------------------------------------------------------------------

  const renderMessage = (message: CompilerMessage, i: number) => {
    const isError = message.severity === 'error';
    // Only files open in the editor can be revealed; imported library files cannot.
    const canReveal = message.line !== undefined && files.some((f) => f.name === message.file);
    return (
      <button
        key={`${message.severity}-${i}`}
        type="button"
        onClick={() => revealMessage(message)}
        disabled={!canReveal}
        className={cn(
          'w-full text-left p-3 rounded-lg border transition-colors focus:outline-none focus-visible:ring-2',
          isError
            ? 'bg-red-500/10 border-red-500/30 focus-visible:ring-red-400'
            : 'bg-yellow-500/10 border-yellow-500/30 focus-visible:ring-yellow-400',
          canReveal && (isError ? 'hover:bg-red-500/20' : 'hover:bg-yellow-500/20'),
          !canReveal && 'cursor-default'
        )}
      >
        <div className={cn('flex items-center gap-2', isError ? 'text-red-400' : 'text-yellow-400')}>
          {isError ? <XCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span className="text-xs font-medium">{isError ? 'Error' : 'Warning'}</span>
          {message.file && message.line !== undefined && (
            <span className="text-xs opacity-80 truncate">
              {message.file}:{message.line}:{message.column}
            </span>
          )}
        </div>
        <p className={cn('mt-1 text-sm', isError ? 'text-red-300' : 'text-yellow-300')}>{message.message}</p>
      </button>
    );
  };

  const renderParamInput = (
    param: AbiParameter,
    index: number,
    inputValue: string,
    onChange: (value: string) => void
  ) => (
    <input
      key={index}
      type="text"
      aria-label={`${param.name || `argument ${index + 1}`} (${param.type})`}
      placeholder={`${param.name || `arg${index}`} (${param.type})`}
      value={inputValue}
      onChange={(e) => onChange(e.target.value)}
      className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-sm font-mono hover:border-gray-500 focus:border-primary-500 focus:outline-none"
    />
  );

  const renderCompilePanel = () => (
    <div className="p-4 space-y-4">
      {/* Compiler Version */}
      <div>
        <label htmlFor="solc-version" className="block text-xs font-medium text-gray-400 mb-2">COMPILER</label>
        <select
          id="solc-version"
          value={solcVersion}
          onChange={(e) => setSolcVersion(e.target.value)}
          className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm hover:border-gray-500 focus:border-primary-500 focus:outline-none"
        >
          <option value="auto">Auto (newest the pragma allows)</option>
          {solcVersions.map((v) => (
            <option key={v} value={v}>{v}</option>
          ))}
        </select>
        <p className="mt-1.5 text-xs text-gray-500">
          The official solc compiler runs in your browser. The first compile downloads it (about 8 MB).
        </p>
      </div>

      {/* Compile Button */}
      <button
        onClick={() => void compile()}
        disabled={isCompiling || !activeFile}
        className={cn(
          "w-full min-w-0 flex items-center justify-center gap-2 px-3 py-3 rounded-lg font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400",
          isCompiling
            ? "bg-gray-600 cursor-not-allowed"
            : "bg-primary-600 hover:bg-primary-700 active:bg-primary-800"
        )}
      >
        {isCompiling ? (
          <>
            <RefreshCw className="w-4 h-4 animate-spin" />
            Compiling...
          </>
        ) : (
          <>
            <Play className="w-4 h-4 flex-shrink-0" />
            <span className="truncate">Compile {activeFile?.name}</span>
          </>
        )}
      </button>

      {isCompiling && (
        <div className="space-y-2" aria-hidden="true">
          <div className="h-10 rounded-lg bg-gray-700/60 animate-pulse" />
          <div className="h-16 rounded-lg bg-gray-700/40 animate-pulse" />
        </div>
      )}

      {!isCompiling && !compilationResult && (
        <p className="text-xs text-gray-500">
          Press Compile or Ctrl+S (Cmd+S on Mac). Errors are underlined in the editor; click one here to jump to it.
        </p>
      )}

      {/* Compilation Result */}
      {compilationResult && (
        <div className="space-y-3">
          <div className={cn(
            "flex items-center gap-2 p-3 rounded-lg",
            compilationResult.success
              ? "bg-green-500/20 text-green-400"
              : "bg-red-500/20 text-red-400"
          )}>
            {compilationResult.success ? (
              <CheckCircle className="w-5 h-5" />
            ) : (
              <XCircle className="w-5 h-5" />
            )}
            <span className="text-sm font-medium">
              {compilationResult.success
                ? `Compiled with solc ${compilationResult.compilerVersion} (${compilationResult.compileTime}ms)`
                : 'Compilation failed'}
            </span>
          </div>

          {compilationResult.errors.map(renderMessage)}
          {compilationResult.warnings.map(renderMessage)}

          {/* Compiled Contracts */}
          {compiledContracts.map((contract) => {
            const runtimeBytes = byteLength(contract.deployedBytecode);
            return (
              <div key={contract.name} className="p-3 bg-gray-700/50 rounded-lg">
                <p className="font-medium break-all mb-2">{contract.name}</p>
                <div className="flex items-center gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        void navigator.clipboard.writeText(JSON.stringify(contract.abi, null, 2));
                        log('info', `Copied the ${contract.name} ABI`);
                      }}
                      className="text-xs px-2 py-1 bg-gray-600 hover:bg-gray-500 active:bg-gray-400 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                    >
                      Copy ABI
                    </button>
                    {isDeployable(contract) && (
                      <button
                        onClick={() => {
                          void navigator.clipboard.writeText(contract.bytecode);
                          log('info', `Copied the ${contract.name} bytecode`);
                        }}
                        className="text-xs px-2 py-1 bg-gray-600 hover:bg-gray-500 active:bg-gray-400 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                      >
                        Copy Bytecode
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-xs text-gray-400 space-y-1">
                  {isDeployable(contract) ? (
                    <>
                      <p>Runtime size: {runtimeBytes.toLocaleString()} bytes</p>
                      {contract.gasEstimates && contract.gasEstimates.creation.totalCost !== 'infinite' && (
                        <p>Deploy gas estimate: {Number(contract.gasEstimates.creation.totalCost).toLocaleString()}</p>
                      )}
                      {runtimeBytes > MAX_RUNTIME_BYTES && (
                        <p className="text-yellow-400">
                          Over the 24,576 byte limit (EIP-170). Networks will refuse to deploy it.
                        </p>
                      )}
                    </>
                  ) : (
                    <p>Interface or abstract contract: nothing to deploy.</p>
                  )}
                  <p>ABI: {contract.abi.length} items</p>
                </div>
              </div>
            );
          })}

          {compilationResult.success && deployableContracts.length > 0 && (
            <button
              onClick={() => setActivePanel('deploy')}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium bg-orange-600/20 text-orange-300 border border-orange-600/30 hover:bg-orange-600/30 active:bg-orange-600/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
            >
              <Rocket className="w-4 h-4" />
              Go to Deploy
            </button>
          )}
        </div>
      )}
    </div>
  );

  const renderDeployPanel = () => (
    <div className="p-4 space-y-4">
      {/* Environment */}
      <div>
        <label htmlFor="deploy-env" className="block text-xs font-medium text-gray-400 mb-2">ENVIRONMENT</label>
        <select
          id="deploy-env"
          value={environment}
          onChange={(e) => selectEnvironment(e.target.value === 'injected' ? 'injected' : 'vm')}
          className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm hover:border-gray-500 focus:border-primary-500 focus:outline-none"
        >
          {ENVIRONMENTS.map(env => (
            <option key={env.id} value={env.id}>{env.name}</option>
          ))}
        </select>
        <p className="mt-1.5 text-xs text-gray-500">{environmentInfo.description}</p>
      </div>

      {/* Account */}
      <div>
        <span className="block text-xs font-medium text-gray-400 mb-2">ACCOUNT</span>
        {environment === 'vm' ? (
          vmError ? (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-300 space-y-2">
              <p>{vmError}</p>
              <button
                onClick={startVm}
                className="text-xs px-2 py-1 rounded bg-red-500/20 hover:bg-red-500/30 active:bg-red-500/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              >
                Try again
              </button>
            </div>
          ) : vmAccounts === null ? (
            <div className="h-9 rounded-lg bg-gray-700/60 animate-pulse" aria-label="Starting the in-browser EVM" />
          ) : (
            <select
              aria-label="Account"
              value={selectedAccount}
              onChange={(e) => setSelectedAccount(e.target.value)}
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm font-mono hover:border-gray-500 focus:border-primary-500 focus:outline-none"
            >
              {vmAccounts.map(a => (
                <option key={a.address} value={a.address}>
                  {shortAddress(a.address)} ({formatEtherShort(a.balance)} ETH)
                </option>
              ))}
            </select>
          )
        ) : wallet ? (
          <div className="p-3 rounded-lg bg-gray-700/50 text-xs space-y-1">
            <p className="font-mono text-sm text-gray-200">{shortAddress(wallet.address)}</p>
            <p className="text-gray-400">{formatEtherShort(wallet.balance)} ETH on {wallet.networkName}</p>
            {wallet.chainId === 1n && (
              <p className="text-yellow-400">This is Ethereum Mainnet. Deploying spends real ETH.</p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {walletError && (
              <p className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-300">{walletError}</p>
            )}
            <button
              onClick={() => void connectWalletFromUi()}
              disabled={isConnectingWallet || !window.ethereum}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium bg-primary-600 hover:bg-primary-700 active:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            >
              {isConnectingWallet ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
              {isConnectingWallet ? 'Waiting for your wallet...' : 'Connect wallet'}
            </button>
          </div>
        )}
      </div>

      {/* Gas Limit */}
      {environment === 'vm' ? (
        <div>
          <label htmlFor="gas-limit" className="block text-xs font-medium text-gray-400 mb-2">GAS LIMIT</label>
          <input
            id="gas-limit"
            type="text"
            inputMode="numeric"
            value={gasLimit}
            onChange={(e) => setGasLimit(e.target.value)}
            className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm hover:border-gray-500 focus:border-primary-500 focus:outline-none"
          />
        </div>
      ) : (
        <p className="text-xs text-gray-500">Your wallet estimates gas and shows the fee before you confirm.</p>
      )}

      {/* Value */}
      <div>
        <label htmlFor="tx-value" className="block text-xs font-medium text-gray-400 mb-2">VALUE</label>
        <div className="flex gap-2">
          <input
            id="tx-value"
            type="text"
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="flex-1 min-w-0 bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm hover:border-gray-500 focus:border-primary-500 focus:outline-none"
          />
          <select
            aria-label="Value unit"
            value={valueUnit}
            onChange={(e) => setValueUnit(parseValueUnit(e.target.value, valueUnit))}
            className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm hover:border-gray-500 focus:border-primary-500 focus:outline-none"
          >
            <option value="wei">Wei</option>
            <option value="gwei">Gwei</option>
            <option value="ether">Ether</option>
          </select>
        </div>
        <p className="mt-1.5 text-xs text-gray-500">Ether sent with a deploy or a payable function call.</p>
      </div>

      {/* Deploy Contracts */}
      <div>
        <span className="block text-xs font-medium text-gray-400 mb-2">CONTRACT</span>
        {deployableContracts.length === 0 ? (
          <div className="text-sm text-gray-400 p-4 bg-gray-700/50 rounded-lg text-center space-y-2">
            <p>{compilationResult ? 'Nothing deployable in the last compile.' : 'No compiled contracts yet.'}</p>
            <button
              onClick={() => setActivePanel('compile')}
              className="text-xs px-3 py-1.5 rounded bg-gray-600 hover:bg-gray-500 active:bg-gray-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            >
              Open Compile
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {deployableContracts.map((contract) => {
              const ctorInputs = contract.abi.find((item) => item.type === 'constructor')?.inputs ?? [];
              const busy = busyAction === `deploy:${contract.name}`;
              return (
                <div key={contract.name} className="space-y-1.5">
                  {ctorInputs.map((param, j) =>
                    renderParamInput(param, j, constructorInputs[contract.name]?.[argKey(param, j)] ?? '', (v) =>
                      updateConstructorInput(contract.name, argKey(param, j), v)
                    )
                  )}
                  <button
                    onClick={() => void deployContract(contract)}
                    disabled={busyAction !== null || !environmentReady && environment === 'vm'}
                    className="w-full flex items-center justify-between p-3 bg-orange-600 hover:bg-orange-700 active:bg-orange-800 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
                  >
                    <span className="font-medium">Deploy {contract.name}</span>
                    {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const renderContractsPanel = () => (
    <div className="p-4 space-y-3">
      {deployedContracts.length === 0 ? (
        <div className="text-sm text-gray-400 p-8 text-center space-y-3">
          <Box className="w-12 h-12 mx-auto opacity-50" />
          <p>No deployed contracts</p>
          <p className="text-xs text-gray-500">Compile a contract, then deploy it to call its functions here.</p>
          <button
            onClick={() => setActivePanel(deployableContracts.length > 0 ? 'deploy' : 'compile')}
            className="text-xs px-3 py-1.5 rounded bg-gray-600 hover:bg-gray-500 active:bg-gray-400 text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
          >
            {deployableContracts.length > 0 ? 'Open Deploy' : 'Open Compile'}
          </button>
        </div>
      ) : (
        deployedContracts.map(contract => {
          const functions = contract.abi.filter(isAbiFunction);
          const acceptsEther = contract.abi.some(
            (item) => item.type === 'receive' || (item.type === 'fallback' && item.stateMutability === 'payable')
          );
          return (
            <div key={contract.id} className="bg-gray-700/50 rounded-lg overflow-hidden">
              {/* Header */}
              <button
                onClick={() => toggleContractExpanded(contract.id)}
                aria-expanded={expandedContracts.has(contract.id)}
                className="w-full flex items-center justify-between p-3 hover:bg-gray-700/70 active:bg-gray-700 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-400"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {expandedContracts.has(contract.id) ? (
                    <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  )}
                  <span className="font-medium text-orange-400 truncate">{contract.name}</span>
                </div>
                <span className="text-xs text-gray-400 flex items-center gap-1 flex-shrink-0">
                  {contract.environment === 'vm' ? <Cpu className="w-3 h-3" /> : <Wallet className="w-3 h-3" />}
                  {contract.networkName}
                </span>
              </button>

              {/* Functions */}
              {expandedContracts.has(contract.id) && (
                <div className="border-t border-gray-600 p-3 space-y-3">
                  <div className="flex items-center gap-2 text-xs text-gray-400">
                    <span>at</span>
                    <span className="font-mono bg-gray-800 px-2 py-0.5 rounded truncate">
                      {contract.address}
                    </span>
                    <button
                      onClick={() => void navigator.clipboard.writeText(contract.address)}
                      className="p-1 hover:bg-gray-600 active:bg-gray-500 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                      aria-label="Copy address"
                      title="Copy address"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => removeDeployedContract(contract.id)}
                      className="p-1 hover:bg-gray-600 active:bg-gray-500 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                      aria-label="Remove from list"
                      title="Remove from list"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  {functions.length === 0 && !acceptsEther && (
                    <p className="text-xs text-gray-500">This contract has no public functions.</p>
                  )}

                  {functions.map((func) => {
                    const fragment = FunctionFragment.from(func);
                    const signature = fragment.format();
                    const inputs = func.inputs ?? [];
                    const isView = fragment.constant;
                    const busy = busyAction === `${contract.id}:${signature}`;

                    return (
                      <div key={signature} className="space-y-1.5">
                        {inputs.map((param, j) =>
                          renderParamInput(param, j, functionInputs[contract.id]?.[signature]?.[argKey(param, j)] ?? '', (v) =>
                            updateFunctionInput(contract.id, signature, argKey(param, j), v)
                          )
                        )}
                        <button
                          onClick={() => void callContractFunction(contract, func)}
                          disabled={busyAction !== null}
                          title={signature}
                          className={cn(
                            "w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2",
                            isView
                              ? "bg-blue-600/20 text-blue-400 hover:bg-blue-600/30 active:bg-blue-600/40 border border-blue-600/30 focus-visible:ring-blue-400"
                              : fragment.payable
                                ? "bg-red-600/20 text-red-300 hover:bg-red-600/30 active:bg-red-600/40 border border-red-600/30 focus-visible:ring-red-400"
                                : "bg-orange-600/20 text-orange-400 hover:bg-orange-600/30 active:bg-orange-600/40 border border-orange-600/30 focus-visible:ring-orange-400"
                          )}
                        >
                          <span className="truncate">{func.name}{fragment.payable ? ' (payable)' : ''}</span>
                          {busy ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : isView ? (
                            <Eye className="w-4 h-4" />
                          ) : (
                            <Send className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    );
                  })}

                  {acceptsEther && (
                    <button
                      onClick={() => void sendEther(contract)}
                      disabled={busyAction !== null}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium bg-red-600/20 text-red-300 hover:bg-red-600/30 active:bg-red-600/40 border border-red-600/30 disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                      title="Send the VALUE set in the Deploy panel with no calldata"
                    >
                      <span>Send ether (receive)</span>
                      {busyAction === `${contract.id}:receive` ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Coins className="w-4 h-4" />}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );

  const renderTransactionsPanel = () => (
    <div className="p-4 space-y-2">
      {transactions.length === 0 ? (
        <div className="text-sm text-gray-400 p-8 text-center space-y-2">
          <Activity className="w-12 h-12 mx-auto opacity-50" />
          <p>No transactions yet</p>
          <p className="text-xs text-gray-500">Deploys, calls and transactions appear here with their gas and results.</p>
        </div>
      ) : (
        transactions.map(tx => (
          <div key={tx.id} className="p-3 bg-gray-700/50 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 min-w-0">
                {tx.status === 'success' ? (
                  <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
                )}
                <span className="font-medium text-sm truncate">
                  {tx.type === 'deploy' ? 'Deploy' : tx.functionName}
                </span>
                {tx.contractName && (
                  <span className="text-xs text-gray-400 truncate">({tx.contractName})</span>
                )}
              </div>
              <span className="text-xs text-gray-400 flex-shrink-0">
                {tx.timestamp.toLocaleTimeString()}
              </span>
            </div>

            <div className="text-xs font-mono text-gray-400 space-y-1">
              <p>{tx.type === 'call' ? 'Call (no transaction)' : 'Transaction'} on {tx.networkName}</p>
              {tx.txHash && <p className="truncate">TX: {tx.txHash}</p>}
              <p className="truncate">From: {tx.from}</p>
              {tx.to && <p className="truncate">To: {tx.to}</p>}
              {tx.value !== '0' && <p>Value: {tx.value}</p>}
              <p>{tx.type === 'call' ? 'Execution gas' : 'Gas used'}: {tx.gasUsed}</p>
              {tx.result !== undefined && tx.result !== '' && (
                <p className="text-green-400 break-all">Result: {tx.result}</p>
              )}
              {tx.error && <p className="text-red-400 break-all">Error: {tx.error}</p>}
            </div>
          </div>
        ))
      )}
    </div>
  );

  // ---------------------------------------------------------------------------
  // RENDER
  // ---------------------------------------------------------------------------

  const iconButton =
    'p-1 hover:bg-gray-700 active:bg-gray-600 rounded transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400';

  return (
    <div
      ref={containerRef}
      className={cn(
        "flex flex-col h-screen bg-gray-900 text-white overflow-hidden",
        isFullscreen && "fixed inset-0 z-50"
      )}
    >
      {/* Header */}
      <header className="flex items-center justify-between px-4 h-12 bg-gray-800 border-b border-gray-700 flex-shrink-0">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="flex items-center gap-1.5 px-2 py-1 text-gray-400 hover:text-white hover:bg-gray-700 active:bg-gray-600 rounded transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            title="Back to Home"
            aria-label="Back to Home"
          >
            <Home className="w-4 h-4" />
          </Link>
          <div className="w-px h-5 bg-gray-700" />
          <Code2 className="w-5 h-5 text-purple-500" />
          <h1 className="font-semibold text-sm">Solidity IDE</h1>
          <span className="text-xs px-2 py-0.5 bg-purple-600/30 text-purple-400 rounded">
            {solcVersion === 'auto' ? `solc ${compilationResult?.compilerVersion ?? 'auto'}` : `solc ${solcVersion}`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => void compile()}
            disabled={isCompiling}
            className="flex items-center gap-2 px-3 py-1.5 bg-green-600 hover:bg-green-700 active:bg-green-800 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-300"
          >
            {isCompiling ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {isCompiling ? 'Compiling...' : 'Compile'}
          </button>

          <div className="w-px h-6 bg-gray-700" />

          <button
            onClick={() => setActivePanel('deploy')}
            className="flex items-center gap-1.5 px-2 py-1 text-sm text-gray-400 hover:text-gray-200 hover:bg-gray-700 active:bg-gray-600 rounded transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            title="Change the deploy environment"
          >
            <span
              className={cn(
                'w-2 h-2 rounded-full',
                environmentReady ? 'bg-green-500' : environment === 'vm' && !vmError ? 'bg-yellow-500' : 'bg-red-500'
              )}
            />
            {environment === 'vm' ? <Cpu className="w-4 h-4" /> : <Wallet className="w-4 h-4" />}
            <span>{environmentLabel}</span>
          </button>

          <div className="w-px h-6 bg-gray-700" />

          <button
            onClick={() => {
              if (!isConnected || !address) {
                setShowWalletModal(true);
              } else {
                setShowShareModal(true);
              }
            }}
            className="p-2 hover:bg-gray-700 active:bg-gray-600 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            title="Share"
            aria-label="Share"
          >
            <Share2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-2 hover:bg-gray-700 active:bg-gray-600 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar - Files */}
        {showSidebar && (
          <aside className="w-56 bg-gray-850 border-r border-gray-700 flex flex-col flex-shrink-0">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-700">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Contracts</span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setShowTemplateSelector(true)}
                  className={iconButton}
                  title={`Browse ${SOLIDITY_TEMPLATE_COUNT} contract templates`}
                  aria-label="Browse contract templates"
                >
                  <BookOpen className="w-4 h-4 text-purple-400" />
                </button>
                <button
                  onClick={createNewFile}
                  className={iconButton}
                  title="New file"
                  aria-label="New file"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Templates Quick Access */}
            <button
              onClick={() => setShowTemplateSelector(true)}
              className="mx-2 mt-2 px-3 py-2 bg-purple-600/20 hover:bg-purple-600/30 active:bg-purple-600/40 border border-purple-500/30 rounded-lg text-purple-400 text-xs font-medium flex items-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
            >
              <BookOpen className="w-3.5 h-3.5" />
              {SOLIDITY_TEMPLATE_COUNT} Templates Available
            </button>

            <div className="flex-1 overflow-y-auto py-2">
              {files.map(file => (
                <div
                  key={file.id}
                  role="button"
                  tabIndex={0}
                  className={cn(
                    "group flex items-center gap-2 px-3 py-1.5 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-400",
                    activeFileId === file.id
                      ? "bg-gray-700 text-white"
                      : "text-gray-400 hover:bg-gray-800 hover:text-gray-200"
                  )}
                  onClick={() => openFile(file.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openFile(file.id);
                    }
                  }}
                >
                  <FileCode className="w-4 h-4 text-purple-500" />
                  <span className="flex-1 text-sm truncate">{file.name}</span>
                  {files.length > 1 && (
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteFile(file.id); }}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 hover:bg-gray-600 active:bg-gray-500 rounded transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                      aria-label={`Delete ${file.name}`}
                      title={`Delete ${file.name}`}
                    >
                      <Trash2 className="w-3 h-3 text-red-400" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </aside>
        )}

        {/* Editor */}
        <div
          className="flex-1 flex flex-col bg-gray-900 overflow-hidden border-r border-gray-700"
          style={{ width: `${splitPosition}%` }}
        >
          {/* Tabs */}
          <div className="flex items-center bg-gray-800 border-b border-gray-700 overflow-x-auto">
            {openTabs.map(tabId => {
              const file = files.find(f => f.id === tabId);
              if (!file) return null;

              return (
                <div
                  key={tabId}
                  role="tab"
                  tabIndex={0}
                  aria-selected={activeFileId === tabId}
                  className={cn(
                    "group flex items-center gap-2 px-3 py-2 border-r border-gray-700 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-400",
                    activeFileId === tabId
                      ? "bg-gray-900 text-white"
                      : "bg-gray-800 text-gray-400 hover:text-gray-200"
                  )}
                  onClick={() => setActiveFileId(tabId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveFileId(tabId);
                    }
                  }}
                >
                  <FileCode className="w-4 h-4 text-purple-500" />
                  <span className="text-sm whitespace-nowrap">{file.name}</span>
                  {openTabs.length > 1 && (
                    <button
                      onClick={(e) => closeTab(tabId, e)}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 hover:bg-gray-700 active:bg-gray-600 rounded transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                      aria-label={`Close ${file.name}`}
                      title={`Close ${file.name}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Editor */}
          <div className="flex-1">
            {activeFile && (
              <Editor
                height="100%"
                language="sol"
                path={activeFile.name}
                value={activeFile.content}
                theme={appTheme === 'dark' ? 'vs-dark' : 'light'}
                onChange={(value) => updateFile(activeFile.id, value || '')}
                onMount={handleEditorMount}
                options={{
                  fontSize: 14,
                  minimap: { enabled: true },
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  padding: { top: 16 },
                  fontLigatures: true,
                }}
              />
            )}
          </div>
        </div>

        {/* Right Panel */}
        <div className="w-80 bg-gray-800 flex flex-col flex-shrink-0">
          {/* Panel Tabs */}
          <div className="flex border-b border-gray-700" role="tablist">
            {PANEL_TABS.map(tab => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activePanel === tab.id}
                onClick={() => setActivePanel(tab.id)}
                className={cn(
                  "flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-400",
                  activePanel === tab.id
                    ? "bg-gray-900 text-white border-b-2 border-primary-500"
                    : "text-gray-400 hover:text-gray-200 hover:bg-gray-700/50 active:bg-gray-700"
                )}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
                {tab.id === 'contracts' && deployedContracts.length > 0 && (
                  <span className="text-[10px] px-1 rounded bg-gray-700">{deployedContracts.length}</span>
                )}
              </button>
            ))}
          </div>

          {/* Panel Content */}
          <div className="flex-1 overflow-y-auto">
            {activePanel === 'compile' && renderCompilePanel()}
            {activePanel === 'deploy' && renderDeployPanel()}
            {activePanel === 'contracts' && renderContractsPanel()}
            {activePanel === 'transactions' && renderTransactionsPanel()}
          </div>
        </div>
      </div>

      {/* Console */}
      {showConsole ? (
        <div className="h-40 bg-gray-900 border-t border-gray-700 flex flex-col flex-shrink-0">
          <div className="flex items-center justify-between px-3 py-1.5 bg-gray-800 border-b border-gray-700">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-gray-400" />
              <span className="text-xs font-medium text-gray-400">Console</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setConsoleMessages([])}
                className={iconButton}
                title="Clear console"
                aria-label="Clear console"
              >
                <Trash2 className="w-3.5 h-3.5 text-gray-400" />
              </button>
              <button
                onClick={() => setShowConsole(false)}
                className={iconButton}
                title="Hide console"
                aria-label="Hide console"
              >
                <X className="w-3.5 h-3.5 text-gray-400" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto font-mono text-xs p-2 space-y-1" role="log" aria-live="polite">
            {consoleMessages.length === 0 && (
              <p className="text-gray-600">Compiler output, deployments, calls and events show up here.</p>
            )}
            {consoleMessages.map(msg => (
              <div
                key={msg.id}
                className={cn(
                  "flex items-start gap-2",
                  msg.type === 'error' && "text-red-400",
                  msg.type === 'warn' && "text-yellow-400",
                  msg.type === 'info' && "text-blue-400",
                  msg.type === 'log' && "text-gray-300"
                )}
              >
                <span className="text-gray-600 flex-shrink-0">[{msg.timestamp.toLocaleTimeString()}]</span>
                <span className="whitespace-pre-wrap break-all">{msg.message}</span>
              </div>
            ))}
            <div ref={consoleEndRef} />
          </div>
        </div>
      ) : (
        <button
          onClick={() => setShowConsole(true)}
          className="flex items-center gap-2 px-3 py-1.5 bg-gray-800 border-t border-gray-700 text-xs text-gray-400 hover:text-gray-200 hover:bg-gray-700 active:bg-gray-600 flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-400"
        >
          <Terminal className="w-4 h-4" />
          Show console
          {consoleMessages.length > 0 && <span>({consoleMessages.length})</span>}
        </button>
      )}

      {/* Share Modal */}
      <ShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        projectData={{
          title: activeFile?.name.replace('.sol', '') || 'Solidity Contract',
          description: '',
          files: files.map(f => ({ filename: f.name, content: f.content })),
          category: 'sandbox'
        }}
        onShare={(url) => {
          log('info', `Project shared: ${url}`);
        }}
      />

      {/* Wallet Connect Modal */}
      {showWalletModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="sol-wallet-title">
            <div className="flex justify-between items-center mb-4">
              <h3 id="sol-wallet-title" className="text-lg font-semibold text-gray-900 dark:text-white">Connect Wallet</h3>
              <button
                onClick={() => setShowWalletModal(false)}
                className="p-1 rounded text-gray-500 hover:text-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700 dark:hover:text-gray-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-gray-600 dark:text-gray-400 mb-4">
              Connect your wallet to share projects and access community features.
            </p>
            <WalletConnect onConnect={() => setShowWalletModal(false)} />
          </div>
        </div>
      )}

      {/* Template Selector Modal */}
      {showTemplateSelector && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-6xl max-h-[90vh] mx-4 shadow-2xl flex flex-col overflow-hidden" role="dialog" aria-modal="true" aria-labelledby="sol-templates-title">
            <div className="flex justify-between items-center p-4 border-b border-gray-200 dark:border-gray-700">
              <div>
                <h3 id="sol-templates-title" className="text-lg font-semibold text-gray-900 dark:text-white">Contract Templates</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">{SOLIDITY_TEMPLATE_COUNT} smart contract templates that compile as they are</p>
              </div>
              <button
                onClick={() => setShowTemplateSelector(false)}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 active:bg-gray-200 rounded-lg text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4">
              <TemplateSelector
                onTemplateSelect={handleTemplateSelect}
                chainFilter="ethereum"
                compact={false}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

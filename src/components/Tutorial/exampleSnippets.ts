import type { CodeSnippet } from './CodeSnippetManager';

// Example snippets data
export const exampleSnippets: CodeSnippet[] = [
  {
    id: 'snippet-1',
    title: 'Connect to MetaMask',
    description: 'Simple function to connect to MetaMask wallet',
    language: 'typescript',
    category: 'wallet',
    tags: ['web3', 'metamask', 'wallet'],
    productionReady: true,
    code: `async function connectWallet(): Promise<string> {
  if (!window.ethereum) {
    throw new Error('MetaMask not installed');
  }
  
  const accounts = await window.ethereum.request({
    method: 'eth_requestAccounts'
  });
  
  return accounts[0];
}`
  },
  {
    id: 'snippet-2',
    title: 'ERC-20 Token Balance',
    description: 'Get ERC-20 token balance for an address',
    language: 'typescript',
    category: 'defi',
    tags: ['erc20', 'token', 'balance'],
    productionReady: true,
    code: `import { ethers } from 'ethers';

async function getTokenBalance(
  tokenAddress: string,
  accountAddress: string
): Promise<string> {
  const provider = new ethers.BrowserProvider(window.ethereum);
  const tokenABI = ['function balanceOf(address) view returns (uint256)'];
  const contract = new ethers.Contract(tokenAddress, tokenABI, provider);
  
  const balance = await contract.balanceOf(accountAddress);
  return ethers.formatUnits(balance, 18);
}`
  },
  {
    id: 'snippet-3',
    title: 'Sign Message',
    description: 'Sign a message with user\'s wallet',
    language: 'typescript',
    category: 'wallet',
    tags: ['signature', 'authentication'],
    productionReady: true,
    code: `async function signMessage(message: string): Promise<string> {
  const provider = new ethers.BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();
  const signature = await signer.signMessage(message);
  return signature;
}`
  },
  {
    id: 'snippet-4',
    title: 'Deploy Contract',
    description: 'Deploy a smart contract using ethers.js',
    language: 'typescript',
    category: 'contract',
    tags: ['deployment', 'contract'],
    productionReady: true,
    code: `async function deployContract(
  abi: any[],
  bytecode: string,
  ...args: any[]
): Promise<string> {
  const provider = new ethers.BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();
  
  const factory = new ethers.ContractFactory(abi, bytecode, signer);
  const contract = await factory.deploy(...args);
  await contract.waitForDeployment();
  
  return await contract.getAddress();
}`
  },
  {
    id: 'snippet-5',
    title: 'Listen to Events',
    description: 'Listen to smart contract events',
    language: 'typescript',
    category: 'contract',
    tags: ['events', 'monitoring'],
    productionReady: true,
    code: `async function listenToTransferEvents(
  contractAddress: string,
  callback: (from: string, to: string, amount: bigint) => void
): Promise<void> {
  const provider = new ethers.BrowserProvider(window.ethereum);
  const abi = ['event Transfer(address indexed from, address indexed to, uint256 value)'];
  const contract = new ethers.Contract(contractAddress, abi, provider);
  
  contract.on('Transfer', (from, to, amount) => {
    callback(from, to, amount);
  });
}`
  }
];

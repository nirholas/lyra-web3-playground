# Security Policy

## Overview

smart-contract-playground: Free Solidity compiler & Web3 IDE with interactive tutorials. Learn blockchain development, deploy smart contracts to 8+ chains (Ethereum, Polygon, Base, Arbitrum, Solana). Templates for tokens, NFTs, DeFi, DAOs. Monaco Editor, AI assistance, WCAG accessible. Remix alternative. Gas optimization, MetaMask integration, open source. Beginner-friendly.

## Reporting a Vulnerability

If you discover a security issue, please report it responsibly:

1. **Do NOT** open a public issue
2. Email the maintainer or open a private security advisory on GitHub
3. Include steps to reproduce the vulnerability
4. Allow reasonable time for a fix before disclosure

## Supported Versions

| Version | Supported |
|---------|-----------|
| latest  | ✅        |

<!-- pq-crypto:start -->
## Cryptography and post-quantum readiness

Reviewed 2026-12-10 against NIST FIPS 203 (ML-KEM), FIPS 204 (ML-DSA) and FIPS 205 (SLH-DSA), NIST IR 8547 and NSA CNSA 2.0.

| Area | What this repository uses | Quantum status |
|---|---|---|
| Transport (Node.js) | TLS comes from the OpenSSL bundled with Node. `engines.node` is `^22.20.0 \|\| >=24.5.0`. | Node 22.20+ and 24.5+ bundle OpenSSL 3.5, which offers the hybrid X25519MLKEM768 key exchange (X25519 plus ML-KEM-768, FIPS 203) by default. Node 18 and 20 are end of life and bundle OpenSSL 3.0, which cannot negotiate it. |
| Solana and EVM keys | `server/` (faucet and deployer, ethers) and `x402-facilitator/` (viem) read their funding and settlement keys from environment variables (`FUNDER_PRIVATE_KEY`, `FACILITATOR_PRIVATE_KEY`), never from the repository, and sign with secp256k1 ECDSA. Solana accounts use Ed25519. | Quantum-vulnerable, on the NIST IR 8547 dates for ECDSA and EdDSA. Account keys can only move to a post-quantum scheme through a Solana or Ethereum protocol change; this repository will follow one when it ships. |
| Share links | `src/utils/shareToken.ts` draws 12-character share tokens (about 71 bits) from `crypto.getRandomValues` with rejection sampling, and `tests/shareToken.test.ts` pins that `Math.random` is never used. | Safe. |
| Simulated wallets | The browser sandboxes generate mock addresses and transaction hashes with `Math.random` for demonstration. They never hold or sign with a real key. | Not a security use. |

Dates that apply: NIST IR 8547 (final, October 2026) deprecates quantum-vulnerable signatures and key establishment (RSA, ECDSA, EdDSA, ECDH) after 2030 and disallows them after 2035, and disallows 112-bit symmetric ciphers in 2030. CNSA 2.0 requires quantum-resistant algorithms in new US National Security System acquisitions from 2027-01-01. AES-256 and SHA-256 or stronger keep their security margin against quantum search.

Report a weakness in this section the same way as any other vulnerability. To re-run the scan: `node scripts/pq-scan.mjs <path-to-this-repo>` from [nirholas/three.ws](https://github.com/nirholas/three.ws).
<!-- pq-crypto:end -->

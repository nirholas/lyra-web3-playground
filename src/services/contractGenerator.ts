/**
 * Browser client for /api/generate-contract, the Workers AI endpoint that
 * writes Solidity from a description (see worker/generateContract.ts).
 */

import type { CompileError } from '@/services/solidityCompiler';

export const GENERATE_ENDPOINT = '/api/generate-contract';
export const MIN_PROMPT_CHARS = 10;
export const MAX_PROMPT_CHARS = 2_000;

export interface GeneratedContract {
  code: string;
  contractName: string | null;
  model: string;
}

export interface GenerateContractRequest {
  prompt: string;
  repair?: { code: string; errors: string };
}

export class ContractGenerationError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ContractGenerationError';
  }
}

function isGeneratedContract(value: unknown): value is GeneratedContract {
  if (!value || typeof value !== 'object') return false;
  const { code, contractName, model } = value as Record<string, unknown>;
  return (
    typeof code === 'string' &&
    code.trim() !== '' &&
    (contractName === null || typeof contractName === 'string') &&
    typeof model === 'string'
  );
}

export async function requestGeneratedContract(
  request: GenerateContractRequest,
  options: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {}
): Promise<GeneratedContract> {
  const fetchImpl = options.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(GENERATE_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ContractGenerationError('Could not reach the AI generator. Check your connection and try again.', 0);
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const message =
      body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string'
        ? (body as { error: string }).error
        : `The AI generator returned an error (${response.status}). Try again.`;
    throw new ContractGenerationError(message, response.status);
  }
  if (!isGeneratedContract(body)) {
    throw new ContractGenerationError('The AI generator sent an unexpected answer. Try again.', response.status);
  }
  return body;
}

/**
 * The compiler errors as the model should see them: one formatted message per
 * error, without warnings, so the repair request stays small and on point.
 */
export function formatErrorsForRepair(errors: ReadonlyArray<Pick<CompileError, 'message' | 'formattedMessage'>>): string {
  return errors
    .map((error) => (error.formattedMessage ?? error.message).trim())
    .filter(Boolean)
    .join('\n\n');
}

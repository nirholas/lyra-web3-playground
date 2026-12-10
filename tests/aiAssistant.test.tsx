import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AIAssistant from '../src/components/Sandbox/AIAssistant';

const GENERATED = 'pragma solidity ^0.8.20;\ncontract Counter {}\n';

function stubFetch() {
  const fetchMock = vi.fn(async () =>
    new Response(JSON.stringify({ code: GENERATED, contractName: 'Counter', model: 'test-model' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('AIAssistant on the hosted site', () => {
  it('generates through the Workers AI endpoint, not a localhost backend', async () => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('VITE_API_URL', '');
    const fetchMock = stubFetch();
    const onLog = vi.fn();
    const user = userEvent.setup();

    render(<AIAssistant onLog={onLog} />);
    await user.type(screen.getByPlaceholderText(/ERC721 NFT contract/i), 'A counter with increment and reset');
    await user.click(screen.getByRole('button', { name: /generate contract/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toBe('/api/generate-contract');
    expect(await screen.findByText(/contract Counter/)).toBeInTheDocument();
  });

  it('hides the Explain and Test modes that need the self-hosted backend', () => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('VITE_API_URL', '');

    render(<AIAssistant onLog={vi.fn()} />);

    expect(screen.getByRole('button', { name: /^generate$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^explain$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^test$/i })).not.toBeInTheDocument();
  });

  it('keeps every mode when a self-hosted backend URL is configured', () => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('VITE_API_URL', 'https://api.example.test/api');

    render(<AIAssistant onLog={vi.fn()} />);

    expect(screen.getByRole('button', { name: /^explain$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^test$/i })).toBeInTheDocument();
  });
});

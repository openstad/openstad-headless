export function parseLoginCode(value: unknown): { projectId: number } | null;

export type LoginCodeExchangeResult =
  | { ok: true; jwt: string; expireOnClose: boolean }
  | { ok: false; reason: string };

export function exchangeLoginCode(options: {
  apiUrl: string;
  projectId: number;
  code: string;
  fetchImpl?: typeof fetch;
  retryDelayMs?: number;
  timeoutMs?: number;
}): Promise<LoginCodeExchangeResult>;

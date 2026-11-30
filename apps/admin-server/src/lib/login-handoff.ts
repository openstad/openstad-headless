import {
  exchangeLoginCode,
  parseLoginCode,
} from '@openstad-headless/lib/login-code';

const ADMIN_PROJECT_ID = 1;

export type LoginHandoff =
  { ok: true; jwt: string } | { ok: false; reason: string };

export async function resolveLoginHandoff({
  value,
  apiUrl,
  fetchImpl,
  retryDelayMs,
  timeoutMs,
}: {
  value: string;
  apiUrl: string;
  fetchImpl?: typeof fetch;
  retryDelayMs?: number;
  timeoutMs?: number;
}): Promise<LoginHandoff> {
  const loginCode = parseLoginCode(value);
  if (!loginCode) return { ok: false, reason: 'not_a_login_code' };
  if (loginCode.projectId !== ADMIN_PROJECT_ID) {
    return { ok: false, reason: 'foreign_project' };
  }

  const result = await exchangeLoginCode({
    apiUrl,
    projectId: ADMIN_PROJECT_ID,
    code: value,
    fetchImpl,
    retryDelayMs,
    timeoutMs,
  });
  if (!result.ok) return { ok: false, reason: result.reason };
  return { ok: true, jwt: result.jwt };
}

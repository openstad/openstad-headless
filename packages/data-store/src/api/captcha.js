// Solves the API's spam check (a proof of work in the ALTCHA format, see
// apps/api-server/src/lib/captcha.js): find the number for which
// sha256(salt + number) equals the challenge. Takes about half a second.

const toHex = (buffer) =>
  Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

function base64(text) {
  if (typeof btoa === 'function') return btoa(text);
  return Buffer.from(text, 'utf8').toString('base64');
}

export async function solveCaptcha(challenge) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle)
    throw new Error('Deze browser kan de spamcontrole niet uitvoeren');
  const { algorithm, salt, maxnumber, signature } = challenge || {};
  const target = challenge?.challenge;
  if (algorithm !== 'SHA-256' || !salt || !target)
    throw new Error('Onbekende spamcontrole');

  const encoder = new TextEncoder();
  const max = Number(maxnumber) || 1000000;
  for (let number = 0; number <= max; number++) {
    const hash = toHex(
      await subtle.digest('SHA-256', encoder.encode(salt + number))
    );
    if (hash === target) {
      return base64(
        JSON.stringify({
          algorithm,
          challenge: target,
          number,
          salt,
          signature,
        })
      );
    }
  }
  throw new Error('De spamcontrole kon niet worden opgelost');
}

// POST that answers the API's spam check when it asks for one (status 428
// with a challenge) by solving it and sending the same request again.
export async function postWithCaptcha(api, url, data) {
  const first = await api.fetchWithStatus(
    url,
    { method: 'post', body: JSON.stringify(data) },
    [428]
  );
  if (first.status !== 428) return first.data;

  const altcha = await solveCaptcha(first.data?.captcha);
  return api.fetch(url, {
    method: 'post',
    body: JSON.stringify({ ...data, altcha }),
  });
}

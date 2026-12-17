// ============================================================================
// ForeverForge Desktop Auto-Updater Client
// Communicates with the local loopback API (/api/updater/*) served by
// ForeverForge.exe, and degrades cleanly in standalone web/preview mode.
// ============================================================================

export const APP_VERSION = 'v1.5.0';
export const REPO_SLUG = 'Alekeks/ForeverForge';
export const RELEASES_URL = `https://github.com/${REPO_SLUG}/releases`;

export function defaultUpdaterState() {
  return {
    desktopMode: false,
    platform: 'web',
    currentVersion: APP_VERSION,
    repo: REPO_SLUG,
    repoUrl: `https://github.com/${REPO_SLUG}`,
    releasesUrl: RELEASES_URL,
    autoCheck: true,
    hasToken: false,
    tokenSource: 'none',
    check: {
      status: 'web_mode',
      currentVersion: APP_VERSION,
      releaseUrl: RELEASES_URL,
      message: 'Automatic one-click updates are built into the ForeverForge.exe desktop app.',
    },
    progress: {
      active: false,
      phase: 'idle',
      downloadedBytes: 0,
      totalBytes: 0,
      percent: 0,
      message: '',
    },
  };
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '';
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

async function parseJsonSafe(res) {
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchUpdaterStatus() {
  try {
    const res = await fetch('/api/updater/status', { cache: 'no-store' });
    if (!res.ok) return defaultUpdaterState();
    const data = await parseJsonSafe(res);
    if (!data || !data.desktopMode) return defaultUpdaterState();
    return data;
  } catch {
    return defaultUpdaterState();
  }
}

export async function triggerUpdateCheck() {
  const res = await fetch('/api/updater/check', { method: 'POST', cache: 'no-store' });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data) throw new Error('Update check failed');
  return data;
}

export async function triggerUpdateInstall() {
  const res = await fetch('/api/updater/install', { method: 'POST', cache: 'no-store' });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Could not start update installation');
  }
  return data.status;
}

export async function saveUpdaterConfig({ githubToken, clearToken = false, autoCheck } = {}) {
  const body = {};
  if (clearToken) body.clearToken = true;
  else if (typeof githubToken === 'string') body.githubToken = githubToken;
  if (typeof autoCheck === 'boolean') body.autoCheck = autoCheck;

  const res = await fetch('/api/updater/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Failed to save update settings');
  }
  return data.status;
}

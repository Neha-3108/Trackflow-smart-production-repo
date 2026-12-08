import { handleDemoApiRequest, handleDemoDownload } from './demoFallback.ts';

let inMemoryToken: string | null = null;
let clientDemoFallback = false;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function isClientDemoFallbackActive(): boolean {
  return clientDemoFallback;
}

function shouldUseDemoFallback(url: string, status: number, hasJsonError: boolean): boolean {
  if (url.startsWith('/api/auth/login') || url.startsWith('/api/auth/setup')) {
    return false;
  }
  if (!hasJsonError) return true;
  if (status === 404 || status === 405 || status >= 500) return true;
  return false;
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  if (clientDemoFallback && !url.startsWith('/api/auth/login') && !url.startsWith('/api/auth/setup')) {
    return handleDemoApiRequest<T>(url, options);
  }

  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  let res: Response;
  try {
    res = await fetch(url, { ...options, headers });
  } catch {
    if (!url.startsWith('/api/auth/login') && !url.startsWith('/api/auth/setup')) {
      clientDemoFallback = true;
      return handleDemoApiRequest<T>(url, options);
    }
    throw new Error('Unable to reach TrackFlow server.');
  }

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  const hasJsonError = Boolean(
    data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
  );

  if (!res.ok) {
    if (shouldUseDemoFallback(url, res.status, hasJsonError)) {
      clientDemoFallback = true;
      return handleDemoApiRequest<T>(url, options);
    }
    const errMsg = hasJsonError
      ? (data as { error: string }).error
      : `Request failed with status ${res.status}`;
    throw new Error(errMsg);
  }

  if (data === null && text.trim().startsWith('<')) {
    clientDemoFallback = true;
    return handleDemoApiRequest<T>(url, options);
  }

  return data as T;
}

export async function downloadWithAuth(url: string, fallbackFileName: string): Promise<void> {
  if (clientDemoFallback) {
    handleDemoDownload(url, fallbackFileName);
    return;
  }

  const headers = new Headers();
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  let res: Response;
  try {
    res = await fetch(url, { headers });
  } catch {
    clientDemoFallback = true;
    handleDemoDownload(url, fallbackFileName);
    return;
  }

  if (!res.ok) {
    const text = await res.text();
    let msg = 'Download failed.';
    let parsedError = false;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) {
        msg = parsed.error;
        parsedError = true;
      }
    } catch {
      // ignore
    }
    if (!parsedError || res.status === 404 || res.status >= 500) {
      clientDemoFallback = true;
      handleDemoDownload(url, fallbackFileName);
      return;
    }
    throw new Error(msg);
  }

  const contentType = res.headers.get('Content-Type') || '';
  if (contentType.includes('text/html')) {
    clientDemoFallback = true;
    handleDemoDownload(url, fallbackFileName);
    return;
  }

  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  const fileName = match ? match[1] : fallbackFileName;

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { PROJECT_LINKS } from '../data/rustydb';

export interface ReleaseInfo {
  version: string;
  name: string;
  publishedDate: string;
  /** Exact GitHub release notes page for the latest version (e.g. .../releases/tag/v1.0.0) */
  releaseUrl: string;
  /** Always points to the latest release download / assets section */
  downloadUrl: string;
  /** All GitHub releases archive page */
  releasesUrl: string;
}

interface GitHubReleaseApiPayload {
  tag_name?: unknown;
  name?: unknown;
  published_at?: unknown;
  html_url?: unknown;
  assets?: unknown;
}

const SESSION_CACHE_KEY = 'rustydb_latest_release_v1';
const CACHE_TTL_MS = 10 * 60 * 1000;

export function formatReleaseDate(isoDate: string | undefined, fallback: string): string {
  if (!isoDate) return fallback;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

export function getBuildTimeRelease(): ReleaseInfo {
  const version = import.meta.env.VITE_RELEASE_VERSION?.trim() || PROJECT_LINKS.releaseVersion;
  const name = import.meta.env.VITE_RELEASE_NAME?.trim() || `RustyDB ${version.replace(/^v/, '')}`;
  const publishedDate = import.meta.env.VITE_RELEASE_DATE?.trim() || PROJECT_LINKS.releaseDate;
  const releaseUrl = import.meta.env.VITE_RELEASE_URL?.trim() || PROJECT_LINKS.releaseV1;
  const downloadUrl = import.meta.env.VITE_DOWNLOAD_URL?.trim() || PROJECT_LINKS.downloadLatest;

  return {
    version,
    name,
    publishedDate,
    releaseUrl,
    downloadUrl,
    releasesUrl: PROJECT_LINKS.releases,
  };
}

export function parseGitHubRelease(
  payload: GitHubReleaseApiPayload,
  fallback: ReleaseInfo = getBuildTimeRelease(),
): ReleaseInfo | null {
  const tagName = typeof payload.tag_name === 'string' ? payload.tag_name.trim() : '';
  const htmlUrl = typeof payload.html_url === 'string' ? payload.html_url.trim() : '';

  if (!tagName || !htmlUrl.startsWith(`${PROJECT_LINKS.repo}/releases/`)) {
    return null;
  }

  const rawName = typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : `RustyDB ${tagName.replace(/^v/, '')}`;
  const publishedAt = typeof payload.published_at === 'string' ? payload.published_at : undefined;

  return {
    version: tagName,
    name: rawName,
    publishedDate: formatReleaseDate(publishedAt, fallback.publishedDate),
    releaseUrl: htmlUrl,
    downloadUrl: `${PROJECT_LINKS.releases}/latest`,
    releasesUrl: PROJECT_LINKS.releases,
  };
}

const ReleaseContext = createContext<ReleaseInfo>(getBuildTimeRelease());

export function ReleaseProvider({ children }: { children: ReactNode }) {
  const [release, setRelease] = useState<ReleaseInfo>(() => {
    const fallback = getBuildTimeRelease();
    if (typeof window === 'undefined') return fallback;
    try {
      const cached = window.sessionStorage.getItem(SESSION_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as { timestamp?: number; data?: ReleaseInfo };
        if (
          parsed.data &&
          typeof parsed.timestamp === 'number' &&
          Date.now() - parsed.timestamp < CACHE_TTL_MS &&
          parsed.data.releaseUrl.startsWith(`${PROJECT_LINKS.repo}/releases/`)
        ) {
          return parsed.data;
        }
      }
    } catch {
      // Ignore storage errors (e.g. private browsing restrictions)
    }
    return fallback;
  });

  useEffect(() => {
    let shouldFetch = true;
    try {
      const cached = window.sessionStorage.getItem(SESSION_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as { timestamp?: number };
        if (typeof parsed.timestamp === 'number' && Date.now() - parsed.timestamp < CACHE_TTL_MS) {
          shouldFetch = false;
        }
      }
    } catch {
      // Proceed with fetch
    }

    if (!shouldFetch) return;

    const controller = new AbortController();
    fetch(PROJECT_LINKS.latestReleaseApi, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: GitHubReleaseApiPayload | null) => {
        if (!payload) return;
        const next = parseGitHubRelease(payload, getBuildTimeRelease());
        if (!next) return;
        setRelease(next);
        try {
          window.sessionStorage.setItem(
            SESSION_CACHE_KEY,
            JSON.stringify({ timestamp: Date.now(), data: next }),
          );
        } catch {
          // Ignore storage quota errors
        }
      })
      .catch(() => {
        // Silently keep build-time release metadata if offline or rate-limited
      });

    return () => controller.abort();
  }, []);

  return <ReleaseContext.Provider value={release}>{children}</ReleaseContext.Provider>;
}

export function useLatestRelease(): ReleaseInfo {
  return useContext(ReleaseContext);
}

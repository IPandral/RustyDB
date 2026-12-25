import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  Lock,
  LockOpen,
  Map,
  Search,
  Sliders,
} from 'lucide-react';
import {
  ENV_VARS,
  PROJECT_LINKS,
  REST_ENDPOINTS,
  ROADMAP_PHASES,
  SQL_CAPABILITIES,
  type EnvVarItem,
  type RestEndpoint,
} from '../data/rustydb';
import { useLatestRelease } from '../context/ReleaseContext';

type DocsTab = 'sql' | 'rest' | 'env' | 'roadmap';
type EnvCategoryFilter = 'All' | EnvVarItem['category'];

const METHOD_STYLES: Record<RestEndpoint['method'], string> = {
  GET: 'border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#7DD3FC]',
  POST: 'border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]',
  PUT: 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FCD34D]',
  DELETE: 'border-red-500/35 bg-red-500/10 text-red-300',
};

const ENV_CATEGORIES: EnvCategoryFilter[] = ['All', 'Network', 'Security', 'Storage', 'Tuning'];

export function DocsSection() {
  const release = useLatestRelease();
  const [activeTab, setActiveTab] = useState<DocsTab>('sql');
  const [restSearch, setRestSearch] = useState('');
  const [envCategory, setEnvCategory] = useState<EnvCategoryFilter>('All');

  const filteredEndpoints = useMemo(() => {
    const q = restSearch.trim().toLowerCase();
    if (!q) return REST_ENDPOINTS;
    return REST_ENDPOINTS.filter(
      (ep) =>
        ep.path.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q) ||
        ep.description.toLowerCase().includes(q) ||
        ep.group.toLowerCase().includes(q),
    );
  }, [restSearch]);

  const filteredEnvVars = useMemo(() => {
    if (envCategory === 'All') return ENV_VARS;
    return ENV_VARS.filter((v) => v.category === envCategory);
  }, [envCategory]);

  return (
    <section id="docs" className="relative border-t border-[#232732] bg-[#0A0B0E] py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#38BDF8]">Reference Documentation</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F8FAFC] sm:text-4xl">
              Everything you need to operate RustyDB
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#94A3B8]">
              Concise reference for SQL dialect coverage, all 14 HTTP REST endpoints, runtime configuration knobs, and
              the shipped <span className="font-mono text-[#E2E8F0]">{release.version}</span> roadmap.
            </p>
          </div>

          <a
            href={PROJECT_LINKS.readme}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#323846] bg-[#111318] px-3.5 py-2 font-mono text-xs text-[#CBD5E1] transition-colors hover:border-[#E85D2A]/50 hover:text-white"
          >
            <span>Full README on GitHub</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        {/* Docs Tab Strip */}
        <div
          role="tablist"
          aria-label="Reference documentation tabs"
          className="mt-8 flex flex-wrap gap-2 border-b border-[#232732] pb-4"
        >
          {[
            { id: 'sql' as const, label: 'SQL Reference', icon: BookOpen },
            { id: 'rest' as const, label: `REST API (${REST_ENDPOINTS.length})`, icon: Globe },
            { id: 'env' as const, label: `Config & Env Vars (${ENV_VARS.length})`, icon: Sliders },
            { id: 'roadmap' as const, label: `Roadmap & ${release.version}`, icon: Map },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 font-mono text-xs font-medium transition-colors ${
                activeTab === id
                  ? 'border-[#E85D2A]/60 bg-[#E85D2A]/15 text-[#FF7340]'
                  : 'border-[#232732] bg-[#111318] text-[#94A3B8] hover:border-[#323846] hover:text-[#F1F5F9]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: SQL Reference */}
        {activeTab === 'sql' && (
          <div className="mt-8 space-y-6">
            <div className="grid gap-5 md:grid-cols-2">
              {SQL_CAPABILITIES.supported.map((cat) => (
                <div key={cat.group} className="rounded-xl border border-[#232732] bg-[#111318] p-6">
                  <h3 className="font-display text-base font-semibold text-[#F8FAFC]">{cat.group}</h3>
                  <ul className="mt-4 space-y-2.5">
                    {cat.items.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-sm text-[#CBD5E1]">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-[#F59E0B]/30 bg-[#15120B] p-6">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
                <h3 className="font-display text-base font-semibold text-[#FDE68A]">
                  Explicitly Unsupported in Current Release
                </h3>
              </div>
              <p className="mt-2 text-xs text-[#D6D3D1]">
                To help you evaluate fit quickly, these SQL features are intentionally not yet implemented:
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {SQL_CAPABILITIES.unsupported.map((item) => (
                  <div
                    key={item}
                    className="rounded-lg border border-[#F59E0B]/20 bg-[#0D0F14]/80 px-3 py-2 font-mono text-xs text-[#CBD5E1]"
                  >
                    {item}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: REST API */}
        {activeTab === 'rest' && (
          <div className="mt-8 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-[#94A3B8]">
                Served over <span className="font-mono text-[#F1F5F9]">HTTPS :8080</span> with HTTP Basic Auth (loopback
                HTTP allowed when <span className="font-mono text-[#CBD5E1]">RUSTYDB_ALLOW_UNAUTHENTICATED_LOCAL=1</span>).
              </p>
              <div className="relative w-full sm:w-72">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={restSearch}
                  onChange={(e) => setRestSearch(e.target.value)}
                  placeholder="Filter endpoints (e.g. mget, sql)..."
                  aria-label="Filter REST API endpoints"
                  className="w-full rounded-lg border border-[#232732] bg-[#111318] py-2 pr-3 pl-9 font-mono text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-[#E85D2A] focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#232732] bg-[#111318]">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#232732] bg-[#151821] font-mono text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Path</th>
                    <th className="px-4 py-3">Group</th>
                    <th className="px-4 py-3">Auth</th>
                    <th className="px-4 py-3">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E222D] text-sm">
                  {filteredEndpoints.map((ep) => (
                    <tr key={`${ep.method}-${ep.path}`} className="transition-colors hover:bg-[#171A21]/60">
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block w-16 rounded border px-2 py-0.5 text-center font-mono text-[11px] font-semibold ${METHOD_STYLES[ep.method]}`}
                        >
                          {ep.method}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#F1F5F9]">{ep.path}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[#94A3B8]">{ep.group}</td>
                      <td className="px-4 py-3">
                        {ep.auth ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#CBD5E1]">
                            <Lock className="h-3 w-3 text-[#F59E0B]" aria-hidden="true" />
                            Basic Auth
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#34D399]">
                            <LockOpen className="h-3 w-3" aria-hidden="true" />
                            Public
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#94A3B8]">{ep.description}</td>
                    </tr>
                  ))}
                  {filteredEndpoints.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center font-mono text-xs text-[#64748B]">
                        No endpoints match &ldquo;{restSearch}&rdquo;.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: Config & Env Vars */}
        {activeTab === 'env' && (
          <div className="mt-8 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {ENV_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setEnvCategory(cat)}
                  className={`rounded-md px-3 py-1.5 font-mono text-xs transition-colors ${
                    envCategory === cat
                      ? 'border border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#7DD3FC]'
                      : 'border border-[#232732] bg-[#111318] text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#232732] bg-[#111318]">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#232732] bg-[#151821] font-mono text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    <th className="px-4 py-3">Variable</th>
                    <th className="px-4 py-3">Default</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E222D]">
                  {filteredEnvVars.map((env) => (
                    <tr key={env.name} className="transition-colors hover:bg-[#171A21]/60">
                      <td className="px-4 py-3 font-mono text-xs font-medium text-[#FF7340]">{env.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[#CBD5E1]">{env.defaultVal}</td>
                      <td className="px-4 py-3">
                        <span className="rounded border border-[#232732] bg-[#0D0F14] px-2 py-0.5 font-mono text-[11px] text-[#94A3B8]">
                          {env.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#94A3B8]">{env.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: Roadmap & Latest Release */}
        {activeTab === 'roadmap' && (
          <div className="mt-8 space-y-6">
            {/* Latest Release Banner */}
            <div className="rounded-xl border border-[#E85D2A]/35 bg-gradient-to-r from-[#1A1210] via-[#111318] to-[#111318] p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#E85D2A]/40 bg-[#E85D2A]/15 px-2.5 py-0.5 font-mono text-[11px] text-[#FF7340]">
                    Latest Release · {release.version} · {release.publishedDate}
                  </span>
                  <h3 className="mt-2 font-display text-xl font-bold text-[#F8FAFC]">
                    {release.name}
                  </h3>
                  <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#94A3B8]">
                    Ships MySQL session autocommit with isolated text &amp; prepared writes, atomic schema migrations,
                    upserts, checkpoints with composite point-in-time recovery, and hardened Rustls TLS + least-privilege
                    CI workflows.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
                  <a
                    href={release.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#E85D2A] px-4 py-2.5 font-mono text-xs font-medium text-white transition-colors hover:bg-[#FF7340]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download {release.version}</span>
                  </a>
                  <a
                    href={release.releaseUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#323846] bg-[#111318] px-4 py-2.5 font-mono text-xs font-medium text-[#F1F5F9] transition-colors hover:border-[#E85D2A]/50 hover:text-[#FF7340]"
                  >
                    <span>Release Notes</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <a
                    href={release.releasesUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 px-2 py-2 font-mono text-xs text-[#94A3B8] transition-colors hover:text-[#F1F5F9]"
                  >
                    <span>All Releases</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>

            {/* 6 Phases Grid */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {ROADMAP_PHASES.map((phase) => (
                <div key={phase.phase} className="rounded-xl border border-[#232732] bg-[#111318] p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#FF7340]">{phase.phase}</span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/30 bg-[#34D399]/10 px-2 py-0.5 font-mono text-[10.5px] text-[#6EE7B7]">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      {phase.status}
                    </span>
                  </div>
                  <h4 className="mt-2 font-display text-base font-semibold text-[#F8FAFC]">{phase.title}</h4>
                  <ul className="mt-3 space-y-1.5">
                    {phase.items.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-xs text-[#94A3B8]">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#38BDF8]" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default DocsSection;

import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BarChart3,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Gauge,
  Info,
  TableProperties,
  Zap,
} from 'lucide-react';
import {
  BENCHMARK_METADATA,
  KV_BENCHMARKS,
  SQL_OPTIMIZATION_BENCHMARKS,
  WIRE_BENCHMARKS,
  type WireBenchmarkRow,
  type WireCategory,
} from '../data/benchmarks';

type BenchmarkTab = 'wire' | 'sql' | 'kv';
type WireFilter = 'all' | 'featured' | 'rustydb_faster' | 'mysql_faster' | WireCategory;
type WireSort = 'ratio' | 'rustydb_ms' | 'mysql_ms' | 'name';

const WIRE_FILTERS: { id: WireFilter; label: string }[] = [
  { id: 'featured', label: 'Featured (12)' },
  { id: 'all', label: 'All Workloads (22)' },
  { id: 'rustydb_faster', label: 'RustyDB Faster (11)' },
  { id: 'mysql_faster', label: 'MySQL Faster (11)' },
  { id: 'select', label: 'SELECT' },
  { id: 'ddl_write', label: 'DDL & Writes' },
  { id: 'complex', label: 'Complex SQL' },
  { id: 'scale', label: 'Table Scale' },
];

const OPTIMIZATION_PAIRS = [
  { key: '1k', label: 'Composite Range · 1K Rows', speedup: '10.0× faster' },
  { key: '10k', label: 'Composite Range · 10K Rows', speedup: '6.1× faster' },
  { key: '100k', label: 'Composite Range · 100K Rows', speedup: '4.4× faster' },
  { key: 'plan', label: 'SQL Plan Cache · Cold vs Warm', speedup: '4.4× faster' },
] as const;

function formatComparisonBadge(ratio: number): { text: string; faster: boolean } {
  if (ratio >= 1.0) {
    return { text: `RustyDB ${ratio.toFixed(1)}× faster`, faster: true };
  }
  const mysqlFactor = 1 / ratio;
  return { text: `MySQL ${mysqlFactor.toFixed(1)}× faster`, faster: false };
}

function formatMs(val: number): string {
  if (val < 0.1) return `${val.toFixed(4)} ms`;
  if (val < 10) return `${val.toFixed(3)} ms`;
  return `${val.toFixed(2)} ms`;
}

export function BenchmarkSection() {
  const [activeTab, setActiveTab] = useState<BenchmarkTab>('wire');
  const [wireFilter, setWireFilter] = useState<WireFilter>('featured');
  const [wireSort, setWireSort] = useState<WireSort>('ratio');
  const [showRawTable, setShowRawTable] = useState(false);

  const filteredWire = useMemo(() => {
    const subset = WIRE_BENCHMARKS.filter((row: WireBenchmarkRow) => {
      switch (wireFilter) {
        case 'all':
          return true;
        case 'featured':
          return Boolean(row.featured);
        case 'rustydb_faster':
          return row.ratio >= 1.0;
        case 'mysql_faster':
          return row.ratio < 1.0;
        default:
          return row.category === wireFilter;
      }
    });

    return [...subset].sort((a, b) => {
      if (wireSort === 'ratio') return b.ratio - a.ratio;
      if (wireSort === 'rustydb_ms') return a.rustydbMedianMs - b.rustydbMedianMs;
      if (wireSort === 'mysql_ms') return a.mysqlMedianMs - b.mysqlMedianMs;
      return a.label.localeCompare(b.label);
    });
  }, [wireFilter, wireSort]);

  const fasterCount = WIRE_BENCHMARKS.filter((r) => r.ratio >= 1.0).length;

  return (
    <section id="benchmarks" className="relative border-t border-[#232732] bg-[#0D0F14] py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Heading */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#FF7340]">
              Verified Benchmarks · June 21, 2026
            </p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F8FAFC] sm:text-4xl">
              Honest numbers—both where RustyDB flies and where MySQL leads
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#94A3B8]">
              Every chart below comes verbatim from RustyDB&apos;s published benchmark suite (Criterion in-process
              benches plus all 22 MySQL 8.0.46 wire-protocol workloads). All 22 result-set correctness checks passed
              prior to timing.
            </p>
          </div>

          {/* Top-level Benchmark Mode Tabs */}
          <div
            role="tablist"
            aria-label="Benchmark dataset views"
            className="inline-flex flex-wrap self-start rounded-lg border border-[#232732] bg-[#111318] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'wire'}
              onClick={() => setActiveTab('wire')}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 font-mono text-xs font-medium transition-colors ${
                activeTab === 'wire'
                  ? 'bg-[#E85D2A] text-white'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>MySQL 8 Wire (22)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'sql'}
              onClick={() => setActiveTab('sql')}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 font-mono text-xs font-medium transition-colors ${
                activeTab === 'sql'
                  ? 'bg-[#E85D2A] text-white'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
              <span>SQL Optimizations</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'kv'}
              onClick={() => setActiveTab('kv')}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 font-mono text-xs font-medium transition-colors ${
                activeTab === 'kv'
                  ? 'bg-[#E85D2A] text-white'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>KV Latency</span>
            </button>
          </div>
        </div>

        {/* TAB 1: MySQL 8 Wire Comparison */}
        {activeTab === 'wire' && (
          <div className="mt-10 space-y-6">
            {/* Summary KPI Strip */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-[#232732] bg-[#111318] p-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#64748B]">Wire Comparison</p>
                <p className="mt-2 font-display text-2xl font-bold text-[#F8FAFC] tabular-nums">
                  {fasterCount} / {WIRE_BENCHMARKS.length}{' '}
                  <span className="text-base font-medium text-[#34D399]">faster than MySQL 8</span>
                </p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Strongest on DDL, single-row inserts, Top-N queries, and sub-1K scans.
                </p>
              </div>
              <div className="rounded-xl border border-[#232732] bg-[#111318] p-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#64748B]">Peak Median Speedup</p>
                <p className="mt-2 font-display text-2xl font-bold text-[#FF7340] tabular-nums">
                  14.2×{' '}
                  <span className="text-base font-medium text-[#CBD5E1]">CREATE TABLE</span>
                </p>
                <p className="mt-1 font-mono text-xs text-[#94A3B8] tabular-nums">
                  0.288 ms vs 4.091 ms · Single INSERT 2.4× faster
                </p>
              </div>
              <div className="rounded-xl border border-[#232732] bg-[#111318] p-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#64748B]">Result Parity</p>
                <p className="mt-2 flex items-center gap-2 font-display text-2xl font-bold text-[#34D399] tabular-nums">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  <span>22 / 22 Verified</span>
                </p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Harness checked exact rows & affected counts across both engines first.
                </p>
              </div>
            </div>

            {/* Filter & Sort Controls */}
            <div className="flex flex-col gap-3 rounded-xl border border-[#232732] bg-[#111318] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1.5">
                {WIRE_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setWireFilter(f.id)}
                    className={`rounded-md px-2.5 py-1.5 font-mono text-xs transition-colors ${
                      wireFilter === f.id
                        ? 'border border-[#E85D2A]/50 bg-[#E85D2A]/15 text-[#FF7340]'
                        : 'border border-transparent bg-[#171A21] text-[#94A3B8] hover:border-[#323846] hover:text-[#F1F5F9]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-1.5 font-mono text-xs text-[#94A3B8]">
                  <ArrowUpDown className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                  <span className="sr-only">Sort workloads</span>
                  <select
                    value={wireSort}
                    onChange={(e) => setWireSort(e.target.value as WireSort)}
                    className="rounded-md border border-[#232732] bg-[#0D0F14] px-2.5 py-1.5 font-mono text-xs text-[#F1F5F9] focus:border-[#E85D2A] focus:outline-none"
                  >
                    <option value="ratio">Sort: Highest RustyDB Speedup</option>
                    <option value="rustydb_ms">Sort: Lowest RustyDB Latency</option>
                    <option value="mysql_ms">Sort: Lowest MySQL Latency</option>
                    <option value="name">Sort: Workload Name</option>
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() => setShowRawTable((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-xs transition-colors ${
                    showRawTable
                      ? 'border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#7DD3FC]'
                      : 'border-[#232732] bg-[#0D0F14] text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  <TableProperties className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showRawTable ? 'Hide Raw Table' : 'Raw p50 / p95 Table'}</span>
                </button>
              </div>
            </div>

            {/* Paired Bar Chart Card */}
            <div className="rounded-xl border border-[#232732] bg-[#111318] p-5 sm:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#232732] pb-4">
                <div className="flex items-center gap-5 font-mono text-xs">
                  <span className="inline-flex items-center gap-2 text-[#F1F5F9]">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#E85D2A]" />
                    RustyDB (median ms · lower is better)
                  </span>
                  <span className="inline-flex items-center gap-2 text-[#CBD5E1]">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#38BDF8]" />
                    MySQL 8.0.46 (tmpfs)
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                  Showing {filteredWire.length} of {WIRE_BENCHMARKS.length} workloads
                </span>
              </div>

              <div className="space-y-4">
                {filteredWire.map((row) => {
                  const rowMax = Math.max(row.rustydbMedianMs, row.mysqlMedianMs, 0.01);
                  const rustyPct = Math.max(3, (row.rustydbMedianMs / rowMax) * 100);
                  const mysqlPct = Math.max(3, (row.mysqlMedianMs / rowMax) * 100);
                  const badge = formatComparisonBadge(row.ratio);

                  return (
                    <div
                      key={row.id}
                      className="rounded-lg border border-[#1E222D] bg-[#0D0F14] p-3.5 transition-colors hover:border-[#2E3444]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="font-medium text-sm text-[#F1F5F9]">{row.label}</span>
                          <span className="hidden rounded border border-[#232732] bg-[#151821] px-1.5 py-0.5 font-mono text-[10px] text-[#64748B] sm:inline">
                            {row.id}
                          </span>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                            badge.faster
                              ? 'border border-[#34D399]/30 bg-[#34D399]/10 text-[#6EE7B7]'
                              : 'border border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#7DD3FC]'
                          }`}
                        >
                          {badge.text}
                        </span>
                      </div>

                      <div className="mt-3 space-y-2">
                        {/* RustyDB Bar */}
                        <div className="grid grid-cols-[72px_1fr_112px] items-center gap-3 font-mono text-xs">
                          <span className="text-[#FF7340]">RustyDB</span>
                          <div className="h-2.5 overflow-hidden rounded-full bg-[#171A21]">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#FF7340] to-[#E85D2A] transition-all duration-300"
                              style={{ width: `${rustyPct}%` }}
                            />
                          </div>
                          <span className="text-right text-[#F1F5F9] tabular-nums">
                            {formatMs(row.rustydbMedianMs)}
                          </span>
                        </div>

                        {/* MySQL Bar */}
                        <div className="grid grid-cols-[72px_1fr_112px] items-center gap-3 font-mono text-xs">
                          <span className="text-[#38BDF8]">MySQL 8</span>
                          <div className="h-2.5 overflow-hidden rounded-full bg-[#171A21]">
                            <div
                              className="h-full rounded-full bg-[#38BDF8]/80 transition-all duration-300"
                              style={{ width: `${mysqlPct}%` }}
                            />
                          </div>
                          <span className="text-right text-[#94A3B8] tabular-nums">
                            {formatMs(row.mysqlMedianMs)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Optional Detailed Table */}
              {showRawTable && (
                <div className="mt-6 overflow-x-auto rounded-lg border border-[#232732]">
                  <table className="w-full border-collapse text-left font-mono text-xs">
                    <thead>
                      <tr className="border-b border-[#232732] bg-[#151821] text-[11px] uppercase tracking-wider text-[#94A3B8]">
                        <th className="px-3.5 py-2.5">Workload</th>
                        <th className="px-3.5 py-2.5 text-right text-[#FF7340]">RustyDB p50</th>
                        <th className="px-3.5 py-2.5 text-right text-[#FF7340]">RustyDB p95</th>
                        <th className="px-3.5 py-2.5 text-right text-[#38BDF8]">MySQL p50</th>
                        <th className="px-3.5 py-2.5 text-right text-[#38BDF8]">MySQL p95</th>
                        <th className="px-3.5 py-2.5 text-right">Ratio</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E222D] bg-[#0D0F14] tabular-nums">
                      {filteredWire.map((row) => (
                        <tr key={row.id} className="hover:bg-[#141824]/60">
                          <td className="px-3.5 py-2 text-[#F1F5F9]">{row.label}</td>
                          <td className="px-3.5 py-2 text-right text-[#F1F5F9]">{formatMs(row.rustydbMedianMs)}</td>
                          <td className="px-3.5 py-2 text-right text-[#94A3B8]">{formatMs(row.rustydbP95Ms)}</td>
                          <td className="px-3.5 py-2 text-right text-[#CBD5E1]">{formatMs(row.mysqlMedianMs)}</td>
                          <td className="px-3.5 py-2 text-right text-[#64748B]">{formatMs(row.mysqlP95Ms)}</td>
                          <td
                            className={`px-3.5 py-2 text-right font-medium ${
                              row.ratio >= 1 ? 'text-[#34D399]' : 'text-[#7DD3FC]'
                            }`}
                          >
                            {row.ratio.toFixed(2)}×
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Engineering Transparency Callout */}
              <div className="mt-6 flex items-start gap-3 rounded-lg border border-[#232732] bg-[#0A0B0E] p-4">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" aria-hidden="true" />
                <p className="text-xs leading-relaxed text-[#94A3B8]">
                  <strong className="font-semibold text-[#F1F5F9]">Why publish slower workloads too?</strong> RustyDB
                  beats MySQL 8 on DDL, single-row inserts, ORDER BY + LIMIT, and sub-1K queries, while MySQL 8
                  currently leads on large-table single-row deletes (10K rows), materialized CTEs, and 100K indexed
                  ranges. Publishing all 22 workloads makes trade-offs transparent and tracks real optimization work.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SQL Engine Optimizations */}
        {activeTab === 'sql' && (
          <div className="mt-10 space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              {OPTIMIZATION_PAIRS.map((pair) => {
                const baseline = SQL_OPTIMIZATION_BENCHMARKS.find(
                  (r) => r.pairGroup === pair.key && !r.isOptimized,
                );
                const optimized = SQL_OPTIMIZATION_BENCHMARKS.find(
                  (r) => r.pairGroup === pair.key && r.isOptimized,
                );
                if (!baseline || !optimized) return null;
                const optPct = Math.max(4, (optimized.medianMs / baseline.medianMs) * 100);

                return (
                  <div key={pair.key} className="rounded-xl border border-[#232732] bg-[#111318] p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-[#F8FAFC]">{pair.label}</h3>
                      <span className="rounded-full border border-[#34D399]/30 bg-[#34D399]/10 px-2.5 py-0.5 font-mono text-xs font-medium text-[#6EE7B7] tabular-nums">
                        {pair.speedup}
                      </span>
                    </div>

                    <div className="mt-4 space-y-3 font-mono text-xs">
                      <div>
                        <div className="mb-1 flex justify-between text-[#94A3B8]">
                          <span>{baseline.note}</span>
                          <span className="tabular-nums">{formatMs(baseline.medianMs)}</span>
                        </div>
                        <div className="h-2.5 rounded-full bg-[#171A21]">
                          <div className="h-full w-full rounded-full bg-[#475569]" />
                        </div>
                      </div>

                      <div>
                        <div className="mb-1 flex justify-between text-[#FF7340]">
                          <span>{optimized.note}</span>
                          <span className="font-semibold text-[#F1F5F9] tabular-nums">
                            {formatMs(optimized.medianMs)}
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-[#171A21]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#FF7340] to-[#E85D2A]"
                            style={{ width: `${optPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Additional SQL Engine Benchmarks */}
            <div className="rounded-xl border border-[#232732] bg-[#111318] p-5 sm:p-6">
              <h3 className="font-display text-base font-semibold text-[#F8FAFC]">
                In-Process Embedded SQL Workloads (Criterion)
              </h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {SQL_OPTIMIZATION_BENCHMARKS.filter((r) => !r.pairGroup).map((row) => (
                  <div key={row.workload} className="rounded-lg border border-[#1E222D] bg-[#0D0F14] p-4">
                    <p className="text-xs font-medium text-[#CBD5E1]">{row.workload}</p>
                    <p className="mt-2 font-mono text-xl font-semibold text-[#F8FAFC] tabular-nums">
                      {formatMs(row.medianMs)}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[#64748B] tabular-nums">
                      p95 {formatMs(row.p95Ms)} · {row.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Key-Value Latency */}
        {activeTab === 'kv' && (
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {KV_BENCHMARKS.map((row) => {
              const singleOpMax = 300;
              const isBatch = row.medianNs > 1000;
              const barPct = isBatch ? 100 : Math.max(10, (row.medianNs / singleOpMax) * 100);

              return (
                <div key={row.operation} className="rounded-xl border border-[#232732] bg-[#111318] p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#FF7340]">
                        {isBatch ? 'Multi-Thread Throughput' : 'Sub-Microsecond RAM Path'}
                      </p>
                      <h3 className="mt-1.5 font-display text-lg font-semibold text-[#F8FAFC]">{row.operation}</h3>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-2xl font-bold text-[#F8FAFC] tabular-nums">{row.median}</div>
                      <div className="text-[11px] text-[#64748B] tabular-nums">p95 {row.p95}</div>
                    </div>
                  </div>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#171A21]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FF7340] to-[#E85D2A]"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                  <p className="mt-3 text-xs text-[#94A3B8]">{row.detail}</p>
                </div>
              );
            })}
          </div>
        )}

        {/* Reproducible Hardware & Methodology Footer */}
        <div className="mt-8 flex flex-col gap-4 rounded-xl border border-[#232732] bg-[#111318] p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#E85D2A]" aria-hidden="true" />
            <div className="space-y-1 text-xs text-[#94A3B8]">
              <p className="text-[#CBD5E1]">
                <strong>Environment ({BENCHMARK_METADATA.measuredDate}):</strong> {BENCHMARK_METADATA.hardware} ·{' '}
                {BENCHMARK_METADATA.os}
              </p>
              <p>
                {BENCHMARK_METADATA.rustydbBuild} vs {BENCHMARK_METADATA.mysqlSetup} · {BENCHMARK_METADATA.client}.
              </p>
              <p className="font-mono text-[11px] text-[#64748B]">
                Reproduce locally: <code className="text-[#CBD5E1]">cargo bench</code> or{' '}
                <code className="text-[#CBD5E1]">python benches/compare/bench_compare.py</code>
              </p>
            </div>
          </div>

          <a
            href={BENCHMARK_METADATA.sourceCsvUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-[#323846] bg-[#171A21] px-3.5 py-2 font-mono text-xs text-[#F1F5F9] transition-colors hover:border-[#E85D2A]/50 hover:text-[#FF7340] lg:self-center"
          >
            <span>Inspect Raw 22-Workload CSV</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

export default BenchmarkSection;

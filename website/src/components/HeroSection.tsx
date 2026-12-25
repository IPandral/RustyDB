import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, Check, Copy, Download, Github, SquareTerminal } from 'lucide-react';
import { PROJECT_LINKS } from '../data/rustydb';
import { KV_BENCHMARKS, SQL_OPTIMIZATION_BENCHMARKS, WIRE_BENCHMARKS } from '../data/benchmarks';
import { useLatestRelease } from '../context/ReleaseContext';

type LineKind = 'cmd' | 'cont' | 'out' | 'ok' | 'comment' | 'muted' | 'json';

interface TermLine {
  kind: LineKind;
  text: string;
  /** Optional prompt rendered before command lines. */
  prompt?: string;
}

interface InterfaceDemo {
  id: string;
  label: string;
  shortLabel: string;
  title: string;
  lines: TermLine[];
}

const DEMOS: InterfaceDemo[] = [
  {
    id: 'mysql',
    label: 'MySQL Wire (:3307)',
    shortLabel: 'MySQL :3307',
    title: 'mysql — TLS · caching_sha2_password',
    lines: [
      { kind: 'cmd', prompt: '$', text: 'mysql -h localhost -P 3307 --protocol=TCP \\' },
      { kind: 'cont', text: '  --ssl-mode=VERIFY_IDENTITY --ssl-ca=ca.crt -u admin -p' },
      { kind: 'muted', text: 'Server version: 8.0.99-RustyDB' },
      { kind: 'cmd', prompt: 'mysql>', text: 'CREATE TABLE users (id INT PRIMARY KEY, name TEXT, age INT);' },
      { kind: 'ok', text: 'Query OK, 0 rows affected' },
      { kind: 'cmd', prompt: 'mysql>', text: "INSERT INTO users VALUES (1, 'Alice', 30), (2, 'Bob', 28);" },
      { kind: 'ok', text: 'Query OK, 2 rows affected' },
      { kind: 'cmd', prompt: 'mysql>', text: 'SELECT id, name FROM users WHERE age >= 28 ORDER BY name;' },
      { kind: 'out', text: '+----+-------+' },
      { kind: 'out', text: '| id | name  |' },
      { kind: 'out', text: '+----+-------+' },
      { kind: 'out', text: '|  1 | Alice |' },
      { kind: 'out', text: '|  2 | Bob   |' },
      { kind: 'out', text: '+----+-------+' },
      { kind: 'muted', text: '2 rows in set' },
    ],
  },
  {
    id: 'kv',
    label: 'Key-Value REPL',
    shortLabel: 'KV REPL',
    title: 'rustydb — key-value mode (default)',
    lines: [
      { kind: 'comment', text: '# Lock-free DashMap store · zero-copy Arc<String> reads' },
      { kind: 'cmd', prompt: '$', text: 'cargo run --release' },
      { kind: 'cmd', prompt: 'rustydb>', text: 'SET session:42 active' },
      { kind: 'ok', text: 'OK' },
      { kind: 'cmd', prompt: 'rustydb>', text: 'GET session:42' },
      { kind: 'out', text: '"active"' },
      { kind: 'cmd', prompt: 'rustydb>', text: 'MSET user:1 Alice user:2 Bob' },
      { kind: 'ok', text: 'OK' },
      { kind: 'cmd', prompt: 'rustydb>', text: 'MGET user:1 user:2' },
      { kind: 'out', text: '1) "Alice"' },
      { kind: 'out', text: '2) "Bob"' },
      { kind: 'comment', text: '# median GET 51.6 ns · writes appended to rustydb.wal (CRC32)' },
    ],
  },
  {
    id: 'rest',
    label: 'HTTPS REST (:8080)',
    shortLabel: 'REST :8080',
    title: 'curl — Axum HTTPS · Basic Auth',
    lines: [
      { kind: 'comment', text: '# PUT = crash-safe sync write · POST = buffered async' },
      { kind: 'cmd', prompt: '$', text: 'curl -u admin:"$RUSTYDB_PASSWORD" -X PUT \\' },
      { kind: 'cont', text: '  https://localhost:8080/kv/greeting \\' },
      { kind: 'cont', text: '  -H "Content-Type: application/json" \\' },
      { kind: 'cont', text: "  -d '{\"value\": \"Hello from RustyDB\"}'" },
      { kind: 'ok', text: 'HTTP/1.1 200 OK' },
      { kind: 'comment', text: '# Same engine, SQL over HTTPS' },
      { kind: 'cmd', prompt: '$', text: 'curl -u admin:"$RUSTYDB_PASSWORD" -X POST \\' },
      { kind: 'cont', text: '  https://localhost:8080/sql/execute \\' },
      { kind: 'cont', text: '  -H "Content-Type: application/json" \\' },
      { kind: 'cont', text: "  -d '{\"query\": \"SELECT * FROM users LIMIT 10\"}'" },
      { kind: 'ok', text: 'HTTP/1.1 200 OK' },
      { kind: 'comment', text: '# Public liveness probe — no credentials required' },
      { kind: 'cmd', prompt: '$', text: 'curl --cacert ./tls/ca.crt https://localhost:8080/health' },
    ],
  },
];

const createTableRatio = WIRE_BENCHMARKS.find((r) => r.id === 'create_table')?.ratio ?? 14.21;
const indexSpeedup = SQL_OPTIMIZATION_BENCHMARKS.find((r) => r.isOptimized && r.pairGroup === '1k')?.speedup ?? '10.0x faster';

const TELEMETRY = [
  { value: KV_BENCHMARKS[0].median, label: 'Embedded KV GET', detail: 'median · lock-free DashMap', accent: 'before:bg-[#E85D2A]' },
  { value: `${createTableRatio.toFixed(1)}×`, label: 'Faster CREATE TABLE', detail: 'vs MySQL 8 · wire median', accent: 'before:bg-[#38BDF8]' },
  { value: `${indexSpeedup.split('x')[0]}×`, label: 'Composite B-Tree Index', detail: 'speedup · 1K-row range', accent: 'before:bg-[#F59E0B]' },
  { value: '75 / 75', label: 'Unit & Wire Tests', detail: 'passing · v1.0.0', accent: 'before:bg-[#34D399]' },
];

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E85D2A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0B0E]';

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to legacy path */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** Commands only (no prompts, no output) — what a developer actually wants to paste. */
function commandsFor(demo: InterfaceDemo): string {
  return demo.lines
    .filter((l) => l.kind === 'cmd' || l.kind === 'cont')
    .map((l) => l.text)
    .join('\n');
}

function lineClass(kind: LineKind): string {
  switch (kind) {
    case 'cmd':
    case 'cont':
      return 'text-[#E2E8F0]';
    case 'ok':
      return 'text-[#34D399]';
    case 'comment':
      return 'text-[#64748B] italic';
    case 'muted':
      return 'text-[#64748B]';
    case 'json':
      return 'text-[#38BDF8]';
    default:
      return 'text-[#94A3B8]';
  }
}

function promptClass(prompt: string): string {
  if (prompt === 'mysql>') return 'text-[#38BDF8]';
  if (prompt === 'rustydb>') return 'text-[#E85D2A]';
  return 'text-[#34D399]';
}

function InterfaceTerminal() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const demo = DEMOS[activeIdx];

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const select = (idx: number) => {
    setActiveIdx(idx);
    setCopied(false);
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let next = idx;
    if (e.key === 'ArrowRight') next = (idx + 1) % DEMOS.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + DEMOS.length) % DEMOS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = DEMOS.length - 1;
    else return;
    e.preventDefault();
    select(next);
    tabRefs.current[next]?.focus();
  };

  const onCopy = async () => {
    const ok = await copyText(commandsFor(demo));
    if (!ok) return;
    setCopied(true);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative">
      {/* Hairline frame offset — machined plate effect */}
      <div aria-hidden="true" className="absolute -inset-px rounded-xl bg-gradient-to-b from-[#323846] via-[#232732] to-transparent" />
      <div className="relative overflow-hidden rounded-xl bg-[#111318] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.85)]">
        <div className="flex items-center justify-between gap-3 border-b border-[#232732] px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <SquareTerminal className="h-4 w-4 shrink-0 text-[#E85D2A]" aria-hidden="true" />
            <p className="truncate font-mono text-[11px] uppercase tracking-[0.14em] text-[#94A3B8]">
              One Engine, Three Interfaces
            </p>
          </div>
          <button
            type="button"
            onClick={onCopy}
            aria-label={copied ? 'Commands copied to clipboard' : `Copy ${demo.label} commands`}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[#232732] bg-[#171A21] px-2.5 py-1 font-mono text-[11px] text-[#94A3B8] transition-colors hover:border-[#323846] hover:text-[#F1F5F9] ${focusRing}`}
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <div role="tablist" aria-label="RustyDB interfaces" className="flex border-b border-[#232732] bg-[#0D0F14]">
          {DEMOS.map((d, idx) => {
            const active = idx === activeIdx;
            return (
              <button
                key={d.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                id={`hero-tab-${d.id}`}
                aria-selected={active}
                aria-controls={`hero-panel-${d.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => select(idx)}
                onKeyDown={(e) => onTabKey(e, idx)}
                className={`relative flex-1 px-2 py-2.5 font-mono text-[11px] font-medium transition-colors sm:px-3 sm:text-xs focus-visible:outline-none focus-visible:bg-[#171A21] ${
                  active ? 'bg-[#171A21] text-[#F1F5F9]' : 'text-[#64748B] hover:text-[#94A3B8]'
                }`}
              >
                <span className="hidden sm:inline">{d.label}</span>
                <span className="sm:hidden">{d.shortLabel}</span>
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 h-px ${active ? 'bg-[#E85D2A]' : 'bg-transparent'}`}
                />
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          id={`hero-panel-${demo.id}`}
          aria-labelledby={`hero-tab-${demo.id}`}
          tabIndex={0}
          className="bg-[#171A21] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#E85D2A]/60"
        >
          <div className="flex items-center gap-2 border-b border-[#232732]/70 px-4 py-2">
            <span className="h-2 w-2 rounded-full bg-[#34D399]" aria-hidden="true" />
            <span className="truncate font-mono text-[11px] text-[#64748B]">{demo.title}</span>
          </div>
          <pre className="h-[340px] overflow-auto px-4 py-4 font-mono text-[12px] leading-[1.7] sm:text-[12.5px]">
            <code>
              {demo.lines.map((line, i) => (
                <div key={`${demo.id}-${i}`} className="whitespace-pre">
                  {line.prompt ? <span className={`${promptClass(line.prompt)} select-none`}>{line.prompt} </span> : null}
                  <span className={lineClass(line.kind)}>{line.text}</span>
                </div>
              ))}
              <div className="mt-0.5 whitespace-pre">
                <span className={`${promptClass(demo.id === 'mysql' ? 'mysql>' : demo.id === 'kv' ? 'rustydb>' : '$')} select-none`}>
                  {demo.id === 'mysql' ? 'mysql>' : demo.id === 'kv' ? 'rustydb>' : '$'}{' '}
                </span>
                <span aria-hidden="true" className="inline-block h-[1.05em] w-[0.55em] translate-y-[2px] bg-[#E85D2A] motion-safe:animate-pulse" />
              </div>
            </code>
          </pre>
        </div>
      </div>
    </div>
  );
}

export function HeroSection() {
  const release = useLatestRelease();
  const telemetry = TELEMETRY.map((item) =>
    item.label === 'Unit & Wire Tests' ? { ...item, detail: `passing · ${release.version}` } : item,
  );

  return (
    <section id="top" aria-labelledby="hero-heading" className="relative isolate overflow-hidden border-b border-[#232732]">
      <div aria-hidden="true" className="bg-blueprint-grid absolute inset-0 -z-20 [mask-image:linear-gradient(to_bottom,black_40%,transparent_100%)]" />
      <div aria-hidden="true" className="bg-hero-glow absolute inset-0 -z-10" />

      <div className="mx-auto max-w-7xl px-4 pt-16 pb-12 sm:px-6 sm:pt-20 lg:px-8 lg:pt-24">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
          <div>
            <a
              href={release.releaseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`group inline-flex items-center gap-2 rounded-full border border-[#232732] bg-[#111318]/80 py-1 pr-3 pl-1 text-xs text-[#94A3B8] transition-colors hover:border-[#323846] hover:text-[#F1F5F9] ${focusRing}`}
            >
              <span className="rounded-full bg-[#E85D2A] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0A0B0E]">
                New
              </span>
              <span className="font-mono">
                {release.version} Released · {PROJECT_LINKS.licenseName} · {PROJECT_LINKS.rustEdition}
              </span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </a>

            <h1
              id="hero-heading"
              className="mt-7 font-display text-[2.5rem] leading-[1.04] font-semibold tracking-[-0.035em] text-[#F8FAFC] sm:text-6xl lg:text-[4.1rem]"
            >
              Memory-first database.
              <br />
              <span className="text-[#E85D2A]">Dual-mode</span> KV + SQL.
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#94A3B8] sm:text-lg">
              A single Rust binary pairing a <span className="text-[#E2E8F0]">lock-free DashMap</span> key-value core with a
              MySQL-dialect SQL engine. Speak <span className="text-[#E2E8F0]">MySQL wire protocol v10 over TLS</span>, call the{' '}
              <span className="text-[#E2E8F0]">HTTPS REST API</span>, or embed it in-process — every write protected by a{' '}
              <span className="text-[#E2E8F0]">crash-safe WAL with point-in-time recovery</span>.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <a
                href={release.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-2 rounded-md bg-[#E85D2A] px-5 py-2.5 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#FF7340] ${focusRing}`}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download {release.version}
              </a>
              <a
                href="#playground"
                className={`inline-flex items-center gap-2 rounded-md border border-[#323846] bg-[#111318] px-5 py-2.5 text-sm font-semibold text-[#F1F5F9] transition-colors hover:border-[#475569] hover:bg-[#171A21] ${focusRing}`}
              >
                <SquareTerminal className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
                Try Live REPL
              </a>
              <a
                href={release.releasesUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-2 rounded-md border border-[#232732] bg-[#0D0F14] px-4 py-2.5 text-sm font-medium text-[#CBD5E1] transition-colors hover:border-[#323846] hover:text-[#F1F5F9] ${focusRing}`}
              >
                Releases
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              <a
                href={PROJECT_LINKS.repo}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-2 rounded-md px-3 py-2.5 text-sm font-medium text-[#94A3B8] transition-colors hover:text-[#F1F5F9] ${focusRing}`}
              >
                <Github className="h-4 w-4" aria-hidden="true" />
                GitHub
              </a>
            </div>

            <dl className="mt-10 flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs text-[#64748B]">
              <div className="flex gap-1.5">
                <dt>wire</dt>
                <dd className="text-[#94A3B8]">:3307 TLS</dd>
              </div>
              <div className="flex gap-1.5">
                <dt>rest</dt>
                <dd className="text-[#94A3B8]">:8080 HTTPS</dd>
              </div>
              <div className="flex gap-1.5">
                <dt>data</dt>
                <dd className="text-[#94A3B8]">./rustydb_data</dd>
              </div>
            </dl>
          </div>

          <InterfaceTerminal />
        </div>

        {/* Telemetry strip */}
        <dl className="mt-16 grid grid-cols-2 overflow-hidden rounded-xl border border-[#232732] bg-[#232732] gap-px lg:grid-cols-4">
          {telemetry.map((m) => (
            <div key={m.label} className={`relative flex flex-col bg-[#0D0F14] px-4 py-5 before:absolute before:top-0 before:left-4 before:h-px before:w-8 sm:px-6 sm:py-6 sm:before:left-6 ${m.accent}`}>
              <dt className="order-2 mt-1.5 text-sm font-medium text-[#CBD5E1]">{m.label}</dt>
              <dd className="order-1 font-display text-2xl font-semibold tracking-tight text-[#F8FAFC] tabular-nums sm:text-3xl">{m.value}</dd>
              <dd className="order-3 mt-0.5 font-mono text-[11px] text-[#64748B]">{m.detail}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export default HeroSection;

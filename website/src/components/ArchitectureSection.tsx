import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { Archive, ArrowRight, Check, ChevronRight, ExternalLink, FileCode2, FolderTree, Lock, RotateCcw, Scissors, type LucideIcon } from 'lucide-react';
import { ARCHITECTURE_LAYERS, PROJECT_LINKS, type ArchLayer } from '../data/rustydb';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E85D2A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0B0E]';

type LayerId = 'clients' | 'wire' | 'http' | 'planner' | 'engines' | 'persistence';

interface Edge {
  id: string;
  from: LayerId;
  to: LayerId;
  d: string;
  label?: { text: string; x: number; y: number; anchor?: 'start' | 'middle' | 'end'; rotate?: number };
}

/* ---------- Diagram geometry (viewBox 0 0 680 644) ---------- */

const EDGES: Edge[] = [
  { id: 'c-w', from: 'clients', to: 'wire', d: 'M180 80 V126' },
  { id: 'c-h', from: 'clients', to: 'http', d: 'M440 80 V126' },
  { id: 'w-p', from: 'wire', to: 'planner', d: 'M180 204 V250', label: { text: 'COM_QUERY · COM_STMT_*', x: 190, y: 231 } },
  { id: 'h-p', from: 'http', to: 'planner', d: 'M440 204 V250', label: { text: '/sql/*', x: 450, y: 231 } },
  {
    id: 'h-kv',
    from: 'http',
    to: 'engines',
    d: 'M560 166 H622 V438 H546',
    label: { text: '/kv/* — bypasses planner', x: 634, y: 300, anchor: 'middle', rotate: 90 },
  },
  {
    id: 'c-e',
    from: 'clients',
    to: 'engines',
    d: 'M60 48 H26 V438 H58',
    label: { text: 'embedded Rust API · zero network hop', x: 16, y: 250, anchor: 'middle', rotate: -90 },
  },
  { id: 'p-e', from: 'planner', to: 'engines', d: 'M189 324 V406', label: { text: 'optimized plan', x: 199, y: 352 } },
  { id: 'e-p-sql', from: 'engines', to: 'persistence', d: 'M189 468 V530', label: { text: 'commit → WAL append', x: 199, y: 504 } },
  { id: 'e-p-kv', from: 'engines', to: 'persistence', d: 'M431 468 V530', label: { text: 'sync PUT / buffered POST', x: 441, y: 504 } },
];

interface DiagramNodeSpec {
  id: LayerId;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  tag: string;
  lines: string[];
}

const NODES: DiagramNodeSpec[] = [
  { id: 'clients', x: 60, y: 16, w: 500, h: 64, title: 'Clients & SDKs', tag: 'embedded · network', lines: ['mysql CLI · Python · Rust · Node.js · HTTP'] },
  { id: 'wire', x: 60, y: 128, w: 240, h: 76, title: 'MySQL Wire v10', tag: ':3307 TLS', lines: ['caching_sha2_password', 'tokio-rustls · prepared stmts'] },
  { id: 'http', x: 320, y: 128, w: 240, h: 76, title: 'HTTPS REST API', tag: ':8080', lines: ['Axum 0.8 · HTTP Basic Auth', 'public /health probe'] },
  {
    id: 'planner',
    x: 60,
    y: 252,
    w: 500,
    h: 72,
    title: 'SQL Parser · Optimizer · Plan Cache',
    tag: '2.5 µs warm lookup',
    lines: ['sqlparser 0.53 · predicate pushdown · hash-join · bounded LRU'],
  },
  { id: 'engines', x: 60, y: 372, w: 500, h: 112, title: 'Dual Storage Engines', tag: 'lock-free RAM', lines: [] },
  {
    id: 'persistence',
    x: 60,
    y: 532,
    w: 500,
    h: 96,
    title: 'WAL · Atomic Snapshots · PITR',
    tag: './rustydb_data',
    lines: ['CRC32 checksums · advisory locks · immutable archives'],
  },
];

const PERSIST_CHIPS = ['sql_wal.log', 'catalog.json', 'rustydb.wal', 'rustydb.db', 'wal_archive/'];

function layerById(id: string): ArchLayer {
  return ARCHITECTURE_LAYERS.find((l) => l.id === id) ?? ARCHITECTURE_LAYERS[0];
}

/* ---------- SVG diagram ---------- */

interface DiagramProps {
  selected: LayerId;
  onSelect: (id: LayerId) => void;
}

function DiagramNode({
  spec,
  selected,
  onSelect,
  children,
}: {
  spec: DiagramNodeSpec;
  selected: boolean;
  onSelect: (id: LayerId) => void;
  children?: ReactNode;
}) {
  const layer = layerById(spec.id);
  const onKeyDown = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(spec.id);
    }
  };

  return (
    <g
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${layer.label} — ${layer.portOrDetail}. Show details.`}
      onClick={() => onSelect(spec.id)}
      onKeyDown={onKeyDown}
      className="group cursor-pointer outline-none"
    >
      <rect
        x={spec.x}
        y={spec.y}
        width={spec.w}
        height={spec.h}
        rx={10}
        strokeWidth={1}
        className={`transition-colors duration-150 ${
          selected
            ? 'fill-[#171A21] stroke-[#E85D2A]'
            : 'fill-[#111318] stroke-[#232732] group-hover:fill-[#14161C] group-hover:stroke-[#3A4152]'
        } group-focus-visible:stroke-[#FF7340] group-focus-visible:[stroke-width:2]`}
      />
      {selected ? <rect x={spec.x} y={spec.y + 14} width={2} height={spec.h - 28} rx={1} fill="#E85D2A" /> : null}
      <text x={spec.x + 18} y={spec.y + 27} className="font-display" fontSize={14} fontWeight={600} fill={selected ? '#F8FAFC' : '#E2E8F0'}>
        {spec.title}
      </text>
      <text
        x={spec.x + spec.w - 16}
        y={spec.y + 27}
        textAnchor="end"
        className="font-mono"
        fontSize={10.5}
        fill={selected ? '#FF7340' : '#64748B'}
      >
        {spec.tag}
      </text>
      {spec.lines.map((line, i) => (
        <text key={line} x={spec.x + 18} y={spec.y + 47 + i * 16} className="font-mono" fontSize={10.5} fill="#64748B">
          {line}
        </text>
      ))}
      {children}
    </g>
  );
}

function InnerBox({ x, y, title, sub, accent }: { x: number; y: number; title: string; sub: string; accent: string }) {
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={226} height={60} rx={7} fill="#0D0F14" stroke="#2A2F3B" />
      <rect x={x} y={y} width={36} height={1.5} fill={accent} />
      <text x={x + 12} y={y + 24} className="font-display" fontSize={12.5} fontWeight={600} fill="#E2E8F0">
        {title}
      </text>
      <text x={x + 12} y={y + 43} className="font-mono" fontSize={10} fill="#64748B">
        {sub}
      </text>
    </g>
  );
}

function ArchitectureDiagram({ selected, onSelect }: DiagramProps) {
  return (
    <svg viewBox="0 0 680 644" className="h-auto w-full" role="group" aria-labelledby="arch-svg-title">
      <title id="arch-svg-title">RustyDB request pipeline: clients, network listeners, SQL planner, dual storage engines, and persistence</title>
      <style>{`
        .arch-flow { stroke-dasharray: 5 6; animation: arch-dash 1.1s linear infinite; }
        @keyframes arch-dash { to { stroke-dashoffset: -22; } }
        @media (prefers-reduced-motion: reduce) { .arch-flow { animation: none; } }
      `}</style>
      <defs>
        <marker id="arch-arrow-idle" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L8 4 L0 8 Z" fill="#3A4152" />
        </marker>
        <marker id="arch-arrow-active" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L8 4 L0 8 Z" fill="#E85D2A" />
        </marker>
      </defs>

      {/* Edges */}
      <g aria-hidden="true">
        {EDGES.map((edge) => {
          const active = edge.from === selected || edge.to === selected;
          return (
            <g key={edge.id}>
              <path
                d={edge.d}
                fill="none"
                stroke={active ? '#E85D2A' : '#2F3442'}
                strokeWidth={active ? 1.5 : 1}
                strokeLinejoin="round"
                className={active ? 'arch-flow' : undefined}
                markerEnd={`url(#${active ? 'arch-arrow-active' : 'arch-arrow-idle'})`}
              />
              {edge.label ? (
                <text
                  x={edge.label.x}
                  y={edge.label.y}
                  textAnchor={edge.label.anchor ?? 'start'}
                  transform={edge.label.rotate ? `rotate(${edge.label.rotate} ${edge.label.x} ${edge.label.y})` : undefined}
                  className="font-mono"
                  fontSize={9.5}
                  fill={active ? '#FF7340' : '#4B5563'}
                >
                  {edge.label.text}
                </text>
              ) : null}
            </g>
          );
        })}
      </g>

      {/* Nodes */}
      {NODES.map((spec) => (
        <DiagramNode key={spec.id} spec={spec} selected={selected === spec.id} onSelect={onSelect}>
          {spec.id === 'engines' ? (
            <>
              <InnerBox x={76} y={408} title="Indexed SQL Tables" sub="B-tree · Bloom · serializable txns" accent="#38BDF8" />
              <InnerBox x={318} y={408} title="DashMap KV Store" sub="sharded · zero-copy Arc<String>" accent="#E85D2A" />
            </>
          ) : null}
          {spec.id === 'persistence' ? (
            <g aria-hidden="true">
              {PERSIST_CHIPS.map((chip, i) => {
                const x = 76 + i * 95;
                const isArchive = chip === 'wal_archive/';
                return (
                  <g key={chip}>
                    <rect x={x} y={588} width={87} height={26} rx={5} fill="#0D0F14" stroke={isArchive ? '#F59E0B' : '#2A2F3B'} strokeOpacity={isArchive ? 0.45 : 1} />
                    <text x={x + 43.5} y={605} textAnchor="middle" className="font-mono" fontSize={10} fill={isArchive ? '#F59E0B' : '#94A3B8'}>
                      {chip}
                    </text>
                  </g>
                );
              })}
            </g>
          ) : null}
        </DiagramNode>
      ))}
    </svg>
  );
}

/* ---------- Detail panel ---------- */

function DetailPanel({ layer, index, onStep }: { layer: ArchLayer; index: number; onStep: (delta: number) => void }) {
  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-xl border border-[#232732] bg-[#111318]">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-[#E85D2A] via-[#E85D2A]/30 to-transparent" />
      <div className="flex items-center justify-between border-b border-[#232732] px-5 py-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#64748B]">
          Layer {String(index + 1).padStart(2, '0')} / {String(ARCHITECTURE_LAYERS.length).padStart(2, '0')}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onStep(-1)}
            aria-label="Previous layer"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#232732] text-[#94A3B8] transition-colors hover:border-[#323846] hover:text-[#F1F5F9] ${focusRing}`}
          >
            <ChevronRight className="h-3.5 w-3.5 rotate-180" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onStep(1)}
            aria-label="Next layer"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#232732] text-[#94A3B8] transition-colors hover:border-[#323846] hover:text-[#F1F5F9] ${focusRing}`}
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div aria-live="polite" className="flex flex-1 flex-col p-5 sm:p-6">
        <span className="inline-flex w-fit items-center rounded-full border border-[#E85D2A]/30 bg-[#E85D2A]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#FF7340]">
          {layer.portOrDetail}
        </span>
        <h3 className="mt-4 font-display text-xl font-semibold text-[#F8FAFC] sm:text-2xl">{layer.label}</h3>
        <p className="mt-1.5 font-mono text-xs text-[#64748B]">{layer.subtitle}</p>
        <p className="mt-4 text-sm leading-relaxed text-[#94A3B8]">{layer.summary}</p>

        <ul className="mt-5 space-y-2.5 border-t border-[#232732] pt-5">
          {layer.details.map((d) => (
            <li key={d} className="flex items-start gap-2.5 text-[13px] leading-snug text-[#CBD5E1]">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E85D2A]" aria-hidden="true" />
              <span>{d}</span>
            </li>
          ))}
        </ul>

        <a
          href={layer.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`group mt-6 flex items-center justify-between gap-3 rounded-lg border border-[#232732] bg-[#0D0F14] px-4 py-3 transition-colors hover:border-[#323846] lg:mt-auto ${focusRing}`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <FileCode2 className="h-4 w-4 shrink-0 text-[#38BDF8]" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-[11px] text-[#64748B]">View source on GitHub</span>
              <span className="block truncate font-mono text-[13px] text-[#E2E8F0]">{layer.sourceFile}</span>
            </span>
          </span>
          <ExternalLink className="h-4 w-4 shrink-0 text-[#64748B] transition-colors group-hover:text-[#F1F5F9]" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

/* ---------- Durability strip ---------- */

interface TreeRow {
  prefix: string;
  name: string;
  note: string;
  kind: 'dir' | 'file';
  accent?: string;
}

const DATA_TREE: TreeRow[] = [
  { prefix: '', name: 'rustydb_data/', note: 'RUSTYDB_DATA_DIR', kind: 'dir' },
  { prefix: '├── ', name: 'rustydb.wal', note: 'KV write-ahead log · CRC32', kind: 'file', accent: 'text-[#FF7340]' },
  { prefix: '├── ', name: 'rustydb.db', note: 'atomic KV snapshot', kind: 'file', accent: 'text-[#FF7340]' },
  { prefix: '├── ', name: 'sql_wal.log', note: 'SQL write-ahead log', kind: 'file', accent: 'text-[#38BDF8]' },
  { prefix: '├── ', name: 'catalog.json', note: 'atomic SQL catalog snapshot', kind: 'file', accent: 'text-[#38BDF8]' },
  { prefix: '└── ', name: 'wal_archive/', note: 'immutable archived segments', kind: 'dir', accent: 'text-[#F59E0B]' },
  { prefix: '    ├── ', name: 'sql/', note: 'archived SQL WAL', kind: 'dir', accent: 'text-[#F59E0B]' },
  { prefix: '    └── ', name: 'kv/', note: 'archived KV WAL', kind: 'dir', accent: 'text-[#F59E0B]' },
];

interface OpStep {
  icon: LucideIcon;
  title: string;
  tag: string;
  description: string;
  command: string;
}

const OPS: OpStep[] = [
  {
    icon: Archive,
    title: 'Backup',
    tag: 'checksummed',
    description: 'Combined KV + SQL backup taken while the data directory is not active.',
    command: 'cargo run --release -- backup --data=./rustydb_data --output=./backups/backup-1',
  },
  {
    icon: RotateCcw,
    title: 'Composite PITR Restore',
    tag: 'sql:42,kv:108',
    description: 'Replay archived WAL segments to an exact SQL + KV recovery point.',
    command:
      'cargo run --release -- restore --backup=./backups/backup-1 --wal-archive=./rustydb_data/wal_archive --output=./restored --target-point=sql:42,kv:108',
  },
  {
    icon: Scissors,
    title: 'wal-prune',
    tag: 'dry-run default',
    description: 'Preview archive pruning before an RFC 3339 cutoff; add --yes to apply.',
    command: 'cargo run --release -- wal-prune --data=./rustydb_data --before=2026-07-01T00:00:00Z',
  },
];

function DurabilityStrip() {
  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-2">
      {/* Directory tree */}
      <div className="overflow-hidden rounded-xl border border-[#232732] bg-[#111318]">
        <div className="flex items-center justify-between border-b border-[#232732] px-5 py-3">
          <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#94A3B8]">
            <FolderTree className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
            On-disk layout
          </span>
          <span className="font-mono text-[11px] text-[#64748B]">default ./rustydb_data</span>
        </div>
        <div className="overflow-x-auto bg-[#171A21] px-5 py-5">
          <ul aria-label="rustydb_data directory tree" className="min-w-[420px] space-y-1.5 font-mono text-[12.5px]">
            {DATA_TREE.map((row) => (
              <li key={`${row.prefix}${row.name}`} className="flex items-baseline justify-between gap-6">
                <span className="whitespace-pre">
                  <span className="text-[#3A4152]" aria-hidden="true">
                    {row.prefix}
                  </span>
                  <span className={row.accent ?? (row.kind === 'dir' ? 'text-[#F1F5F9]' : 'text-[#CBD5E1]')}>{row.name}</span>
                </span>
                <span className="text-right text-[11px] text-[#64748B]">{row.note}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="border-t border-[#232732] px-5 py-3 text-xs leading-relaxed text-[#94A3B8]">
          Every committed transaction and KV mutation is appended to versioned, checksummed write-ahead logs, then compacted into
          atomic snapshots.
        </p>
      </div>

      {/* Admin workflow */}
      <div className="overflow-hidden rounded-xl border border-[#232732] bg-[#111318]">
        <div className="flex items-center justify-between border-b border-[#232732] px-5 py-3">
          <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#94A3B8]">
            <Lock className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
            Offline admin workflow
          </span>
          <span className="font-mono text-[11px] text-[#64748B]">advisory-locked</span>
        </div>
        <ol className="relative px-5 py-5">
          {OPS.map((op, i) => {
            const Icon = op.icon;
            const last = i === OPS.length - 1;
            return (
              <li key={op.title} className="relative flex gap-4 pb-5 last:pb-0">
                {!last ? <span aria-hidden="true" className="absolute top-9 bottom-0 left-[15px] w-px bg-[#232732]" /> : null}
                <span className="relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#232732] bg-[#171A21] text-[#E85D2A]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-[#64748B]">0{i + 1}</span>
                    <h4 className="font-display text-[15px] font-semibold text-[#F1F5F9]">{op.title}</h4>
                    <span className="rounded border border-[#232732] bg-[#0D0F14] px-1.5 py-0.5 font-mono text-[10.5px] text-[#F59E0B]">{op.tag}</span>
                  </div>
                  <p className="mt-1 text-[13px] leading-snug text-[#94A3B8]">{op.description}</p>
                  <pre className="mt-2 overflow-x-auto rounded-md border border-[#232732] bg-[#0D0F14] px-3 py-2 font-mono text-[11.5px] leading-relaxed text-[#CBD5E1]">
                    <code>
                      <span className="select-none text-[#34D399]">$ </span>
                      {op.command}
                    </code>
                  </pre>
                </div>
              </li>
            );
          })}
        </ol>
        <a
          href="#quickstart"
          className={`flex items-center justify-between border-t border-[#232732] px-5 py-3 text-xs text-[#94A3B8] transition-colors hover:text-[#F1F5F9] ${focusRing}`}
        >
          <span>
            Full commands in the <span className="font-mono text-[#E2E8F0]">Backup &amp; PITR</span> quick start tab
          </span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

/* ---------- Section ---------- */

export function ArchitectureSection() {
  const [selected, setSelected] = useState<LayerId>('wire');
  const index = Math.max(
    0,
    ARCHITECTURE_LAYERS.findIndex((l) => l.id === selected),
  );
  const layer = ARCHITECTURE_LAYERS[index];

  const step = (delta: number) => {
    const next = (index + delta + ARCHITECTURE_LAYERS.length) % ARCHITECTURE_LAYERS.length;
    setSelected(ARCHITECTURE_LAYERS[next].id as LayerId);
  };

  return (
    <section id="architecture" aria-labelledby="architecture-heading" className="scroll-mt-20 border-b border-[#232732] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
          <div>
            <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-[#E85D2A]">
              <span aria-hidden="true" className="h-1.5 w-1.5 bg-[#E85D2A]" />
              Architecture
            </p>
            <h2 id="architecture-heading" className="mt-4 font-display text-3xl font-semibold tracking-tight text-[#F8FAFC] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
              From socket to WAL, <span className="text-[#94A3B8]">in one process.</span>
            </h2>
          </div>
          <p className="max-w-xl text-base leading-relaxed text-[#94A3B8] lg:justify-self-end">
            Select any layer of the request pipeline to inspect what it does and jump straight to the Rust source that implements
            it in <span className="font-mono text-sm text-[#E2E8F0]">IPandral/RustyDB</span>.
          </p>
        </div>

        {/* Mobile layer pills */}
        <div className="mt-10 -mx-4 overflow-x-auto px-4 md:hidden">
          <div role="group" aria-label="Architecture layers" className="flex w-max gap-2">
            {ARCHITECTURE_LAYERS.map((l, i) => {
              const active = l.id === selected;
              return (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelected(l.id as LayerId)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${focusRing} ${
                    active ? 'border-[#E85D2A]/60 bg-[#E85D2A]/10 text-[#FF7340]' : 'border-[#232732] bg-[#111318] text-[#94A3B8]'
                  }`}
                >
                  <span className="font-mono text-[10px] text-[#64748B]">0{i + 1}</span>
                  {l.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:mt-14 lg:grid-cols-[1.55fr_1fr]">
          <div className="relative hidden overflow-hidden rounded-xl border border-[#232732] bg-[#0D0F14] p-4 md:block lg:p-6">
            <div aria-hidden="true" className="bg-blueprint-grid absolute inset-0 opacity-70" />
            <div className="relative">
              <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-[#64748B]">
                <span>request pipeline · click a layer</span>
                <a
                  href={PROJECT_LINKS.repo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1 rounded transition-colors hover:text-[#F1F5F9] ${focusRing}`}
                >
                  IPandral/RustyDB
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
              <ArchitectureDiagram selected={selected} onSelect={setSelected} />
            </div>
          </div>
          <DetailPanel layer={layer} index={index} onStep={step} />
        </div>

        <div className="mt-16 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#F59E0B]">Durability</p>
            <h3 className="mt-2 font-display text-2xl font-semibold text-[#F8FAFC]">On-Disk Durability &amp; PITR</h3>
          </div>
          <p className="max-w-md text-sm text-[#94A3B8]">
            Dual crash-safe persistence: append-only checksummed WAL files, atomic snapshots, and archived segments for
            point-in-time recovery.
          </p>
        </div>
        <DurabilityStrip />
      </div>
    </section>
  );
}

export default ArchitectureSection;

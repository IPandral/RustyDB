import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  ChevronRight,
  Database,
  KeyRound,
  Layers,
  Play,
  RotateCcw,
  Sparkles,
  Table2,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  RustyDbSimulator,
  splitStatements,
  type CommandResult,
  type SimulatorMode,
  type SimulatorState,
} from '../engine/simulator';
import { useLatestRelease } from '../context/ReleaseContext';

interface PresetCommand {
  label: string;
  description: string;
  commands: string[];
}

const SQL_PRESETS: PresetCommand[] = [
  {
    label: 'SELECT + WHERE + ORDER',
    description: 'Filter active users and sort by age',
    commands: ['SELECT id, name, role, age FROM users WHERE active = TRUE ORDER BY age DESC;'],
  },
  {
    label: 'JOIN + GROUP BY',
    description: 'Aggregate order spend per user via hash join',
    commands: [
      'SELECT users.name, COUNT(*) AS orders, SUM(orders.amount) AS total_spend FROM users INNER JOIN orders ON users.id = orders.user_id GROUP BY users.name ORDER BY total_spend DESC;',
    ],
  },
  {
    label: 'EXPLAIN Query Plan',
    description: 'Inspect optimizer plan & index selection',
    commands: ['EXPLAIN SELECT id, name FROM users WHERE id = 2 ORDER BY age DESC LIMIT 5;'],
  },
  {
    label: 'Transaction + ROLLBACK',
    description: 'Stage an insert inside BEGIN, inspect, then discard',
    commands: [
      'BEGIN;',
      "INSERT INTO users VALUES (99, 'TempUser', 'guest', 21, TRUE);",
      'SELECT id, name FROM users WHERE id = 99;',
      'ROLLBACK;',
      'SELECT COUNT(*) AS remaining_users FROM users;',
    ],
  },
  {
    label: 'CREATE INDEX + SHOW',
    description: 'Build a composite B-tree index and inspect catalog',
    commands: ['CREATE INDEX idx_orders_user_status ON orders (user_id, status);', 'SHOW INDEXES;'],
  },
  {
    label: 'DESCRIBE users',
    description: 'Inspect table schema & constraints',
    commands: ['DESCRIBE users;'],
  },
];

const KV_PRESETS: PresetCommand[] = [
  {
    label: 'MSET Batch',
    description: 'Write multiple keys in a single batch call',
    commands: ['MSET session:99 active region:primary us-east-1 engine:wal crc32'],
  },
  {
    label: 'MGET Batch',
    description: 'Zero-copy batch read across multiple keys',
    commands: ['MGET app:name engine:mode user:1 user:2'],
  },
  {
    label: 'SET & GET',
    description: 'Sub-microsecond write followed by read',
    commands: ['SET release:latest v1.0.0', 'GET release:latest'],
  },
  {
    label: 'Store INFO',
    description: 'Inspect DashMap memory & operation stats',
    commands: ['INFO'],
  },
  {
    label: 'List KEYS',
    description: 'Enumerate active keys in the store',
    commands: ['KEYS'],
  },
];

interface TerminalEntry {
  id: number;
  result: CommandResult;
}

export function PlaygroundSection() {
  const release = useLatestRelease();
  const simRef = useRef<RustyDbSimulator | null>(null);
  if (!simRef.current) {
    simRef.current = new RustyDbSimulator();
  }

  const nextIdRef = useRef(1);
  const terminalScrollRef = useRef<HTMLDivElement | null>(null);
  const didMountRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<SimulatorMode>('sql');
  const [input, setInput] = useState('');
  const [simState, setSimState] = useState<SimulatorState>(() => simRef.current!.getState());
  const [history, setHistory] = useState<string[]>([]);
  const [historyCursor, setHistoryCursor] = useState<number | null>(null);
  const [entries, setEntries] = useState<TerminalEntry[]>(() => {
    const initial = simRef.current!.executeSql(
      'SELECT id, name, role, age FROM users WHERE active = TRUE ORDER BY age DESC LIMIT 4;',
    );
    return [{ id: 0, result: initial }];
  });

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const el = terminalScrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [entries]);

  const runCommands = (targetMode: SimulatorMode, rawCommands: string[]) => {
    const sim = simRef.current!;
    const newEntries: TerminalEntry[] = [];

    for (const raw of rawCommands) {
      const trimmed = raw.trim();
      if (!trimmed) continue;

      if (targetMode === 'sql') {
        const statements = splitStatements(trimmed);
        for (const stmt of statements) {
          const result = sim.executeSql(stmt);
          newEntries.push({ id: nextIdRef.current++, result });
        }
      } else {
        const result = sim.executeKv(trimmed);
        newEntries.push({ id: nextIdRef.current++, result });
      }
    }

    if (newEntries.length > 0) {
      setEntries((prev) => [...prev.slice(-40), ...newEntries]);
      setSimState(sim.getState());
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;

    setHistory((prev) => [trimmed, ...prev.slice(0, 49)]);
    setHistoryCursor(null);
    setInput('');
    runCommands(mode, [trimmed]);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      if (history.length === 0) return;
      e.preventDefault();
      const nextIdx = historyCursor === null ? 0 : Math.min(historyCursor + 1, history.length - 1);
      setHistoryCursor(nextIdx);
      setInput(history[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      if (historyCursor === null) return;
      e.preventDefault();
      if (historyCursor <= 0) {
        setHistoryCursor(null);
        setInput('');
      } else {
        const nextIdx = historyCursor - 1;
        setHistoryCursor(nextIdx);
        setInput(history[nextIdx]);
      }
    }
  };

  const handleModeSwitch = (nextMode: SimulatorMode) => {
    setMode(nextMode);
    inputRef.current?.focus({ preventScroll: true });
  };

  const handleReset = () => {
    simRef.current!.reset();
    setSimState(simRef.current!.getState());
    setEntries([
      {
        id: nextIdRef.current++,
        result: {
          mode,
          command: 'RESET',
          output: 'Database state restored to initial seed (users, orders, and default KV keys).',
          status: 'info',
          kind: 'meta',
          latency: null,
          latencyNs: null,
        },
      },
    ]);
  };

  const handleClear = () => {
    setEntries([]);
    inputRef.current?.focus({ preventScroll: true });
  };

  const handlePreset = (preset: PresetCommand) => {
    runCommands(mode, preset.commands);
    inputRef.current?.focus({ preventScroll: true });
  };

  const handleInspectTable = (tableName: string) => {
    setMode('sql');
    runCommands('sql', [`SELECT * FROM ${tableName} LIMIT 10;`]);
  };

  const presets =
    mode === 'sql'
      ? SQL_PRESETS
      : KV_PRESETS.map((p) =>
          p.label === 'SET & GET'
            ? { ...p, commands: [`SET release:latest ${release.version}`, 'GET release:latest'] }
            : p,
        );

  return (
    <section id="playground" className="relative border-t border-[#232732] bg-[#0A0B0E] py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E85D2A]/30 bg-[#E85D2A]/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.14em] text-[#FF7340]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>In-Browser Simulation · No Server Required</span>
            </div>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-[#F8FAFC] sm:text-4xl">
              Try RustyDB&apos;s dual-mode REPL right here
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#94A3B8]">
              Switch seamlessly between the <span className="font-mono text-[#38BDF8]">sql&gt;</span> MySQL-dialect
              engine and the <span className="font-mono text-[#FF7340]">kv&gt;</span> key-value store. Run joins,
              aggregates, <span className="font-mono text-[#E2E8F0]">EXPLAIN</span> plans, or stage an uncommitted{' '}
              <span className="font-mono text-[#F59E0B]">BEGIN / ROLLBACK</span> transaction.
            </p>
          </div>

          {/* Mode Toggle */}
          <div
            role="tablist"
            aria-label="REPL mode selector"
            className="inline-flex self-start rounded-lg border border-[#232732] bg-[#111318] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'sql'}
              onClick={() => handleModeSwitch('sql')}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 font-mono text-xs font-medium transition-colors ${
                mode === 'sql'
                  ? 'bg-[#38BDF8]/15 text-[#7DD3FC] ring-1 ring-[#38BDF8]/40'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>sql&gt; SQL Mode</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'kv'}
              onClick={() => handleModeSwitch('kv')}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 font-mono text-xs font-medium transition-colors ${
                mode === 'kv'
                  ? 'bg-[#E85D2A]/20 text-[#FF7340] ring-1 ring-[#E85D2A]/45'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>kv&gt; Key-Value Mode</span>
            </button>
          </div>
        </div>

        {/* Preset Chips */}
        <div className="mt-7 flex flex-wrap items-center gap-2">
          <span className="mr-1 font-mono text-[11px] uppercase tracking-[0.14em] text-[#64748B]">Quick demos:</span>
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              title={preset.description}
              onClick={() => handlePreset(preset)}
              className="group inline-flex items-center gap-1.5 rounded-md border border-[#232732] bg-[#111318] px-3 py-1.5 font-mono text-xs text-[#CBD5E1] transition-colors hover:border-[#323846] hover:bg-[#171A21] hover:text-white"
            >
              <Play
                className={`h-3 w-3 transition-transform group-hover:translate-x-0.5 ${
                  mode === 'sql' ? 'text-[#38BDF8]' : 'text-[#E85D2A]'
                }`}
                aria-hidden="true"
              />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>

        {/* Main Workbench Grid */}
        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Terminal Window */}
          <div className="flex flex-col overflow-hidden rounded-xl border border-[#232732] bg-[#111318] shadow-2xl shadow-black/40">
            {/* Terminal Chrome */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232732] bg-[#151821] px-4 py-2.5">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#323846]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#323846]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#323846]" />
                </div>
                <div className="flex items-center gap-2 font-mono text-xs text-[#94A3B8]">
                  <Terminal className="h-3.5 w-3.5 text-[#E85D2A]" aria-hidden="true" />
                  <span>rustydb {release.version} — {mode === 'sql' ? '--sql' : '--kv'}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {simState.inTransaction && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#FCD34D]">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#F59E0B]" />
                    TXN OPEN ({simState.pendingStatements} staged)
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 rounded border border-[#232732] bg-[#111318] px-2 py-1 font-mono text-[11px] text-[#94A3B8] transition-colors hover:border-[#323846] hover:text-[#F1F5F9]"
                  title="Clear terminal output"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>Clear</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 rounded border border-[#232732] bg-[#111318] px-2 py-1 font-mono text-[11px] text-[#94A3B8] transition-colors hover:border-[#E85D2A]/40 hover:text-[#FF7340]"
                  title="Reset database to initial seed"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset DB</span>
                </button>
              </div>
            </div>

            {/* Output Stream */}
            <div
              ref={terminalScrollRef}
              className="h-[380px] overflow-y-auto bg-[#0D0F14] p-4 font-mono text-xs leading-relaxed sm:h-[430px] sm:p-5 sm:text-[13px]"
              aria-live="polite"
            >
              <div className="mb-4 border-b border-[#1E222D] pb-3 text-[11.5px] text-[#64748B]">
                <p className="text-[#94A3B8]">
                  RustyDB Interactive Simulator <span className="text-[#475569]">|</span> Type{' '}
                  <span className="text-[#E2E8F0]">HELP</span> for supported commands or click a quick demo above.
                </p>
              </div>

              {entries.length === 0 ? (
                <p className="py-10 text-center text-[#64748B]">
                  Terminal cleared. Run a {mode === 'sql' ? 'SQL statement' : 'KV command'} below or pick a demo preset.
                </p>
              ) : (
                <div className="space-y-4">
                  {entries.map(({ id, result }) => (
                    <div key={id} className="space-y-1.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-baseline gap-2">
                          <span
                            className={`shrink-0 font-semibold ${
                              result.mode === 'sql' ? 'text-[#38BDF8]' : 'text-[#FF7340]'
                            }`}
                          >
                            {result.mode === 'sql' ? 'sql>' : 'kv>'}
                          </span>
                          <span className="break-all text-[#F1F5F9]">{result.command}</span>
                        </div>
                        {result.latency && (
                          <span className="shrink-0 rounded border border-[#232732] bg-[#151821] px-1.5 py-0.5 text-[10.5px] text-[#94A3B8] tabular-nums">
                            {result.latency}
                          </span>
                        )}
                      </div>

                      <pre
                        className={`overflow-x-auto whitespace-pre rounded-md border px-3 py-2.5 text-[12px] leading-snug ${
                          result.status === 'error'
                            ? 'border-red-500/30 bg-red-950/20 text-red-300'
                            : result.kind === 'plan'
                              ? 'border-[#38BDF8]/25 bg-[#0F1722] text-[#BAE6FD]'
                              : result.kind === 'txn'
                                ? 'border-[#F59E0B]/25 bg-[#1B160D] text-[#FDE68A]'
                                : 'border-[#1E222D] bg-[#111318] text-[#CBD5E1]'
                        }`}
                      >
                        {result.output}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Interactive Input Form */}
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2 border-t border-[#232732] bg-[#13161E] px-4 py-3"
            >
              <label htmlFor="rustydb-repl-input" className="sr-only">
                Enter {mode === 'sql' ? 'SQL statement' : 'Key-Value command'}
              </label>
              <span
                className={`shrink-0 font-mono text-xs font-semibold ${
                  mode === 'sql' ? 'text-[#38BDF8]' : 'text-[#FF7340]'
                }`}
              >
                {mode === 'sql' ? 'sql>' : 'kv>'}
              </span>
              <input
                ref={inputRef}
                id="rustydb-repl-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  mode === 'sql'
                    ? "SELECT * FROM users WHERE age > 25; (Up/Down for history)"
                    : 'SET key value  |  MGET app:name engine:mode  |  INFO'
                }
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1 bg-transparent font-mono text-xs text-[#F1F5F9] placeholder-[#64748B] focus:outline-none sm:text-[13px]"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#E85D2A] px-3 py-1.5 font-mono text-xs font-medium text-white transition-colors hover:bg-[#FF7340] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E85D2A]"
              >
                <span>Run</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          </div>

          {/* Live State Inspector Sidebar */}
          <aside className="flex flex-col gap-4 rounded-xl border border-[#232732] bg-[#111318] p-5">
            <div className="flex items-center justify-between border-b border-[#232732] pb-3">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-[#E85D2A]" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-[#F8FAFC]">Live Engine Inspector</h3>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider ${
                  simState.inTransaction
                    ? 'border border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FCD34D]'
                    : 'border border-[#34D399]/30 bg-[#34D399]/10 text-[#6EE7B7]'
                }`}
              >
                {simState.inTransaction ? 'Transaction' : 'Autocommit'}
              </span>
            </div>

            {/* SQL Tables */}
            <div>
              <div className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.14em] text-[#64748B]">
                <span>SQL Catalog</span>
                <span className="tabular-nums">{simState.tables.length} tables</span>
              </div>
              <ul className="space-y-1.5">
                {simState.tables.map((t) => (
                  <li key={t.name}>
                    <button
                      type="button"
                      onClick={() => handleInspectTable(t.name)}
                      className="flex w-full items-center justify-between rounded-lg border border-[#232732] bg-[#0D0F14] px-3 py-2 text-left font-mono text-xs transition-colors hover:border-[#38BDF8]/40 hover:bg-[#141824]"
                    >
                      <span className="font-medium text-[#E2E8F0]">{t.name}</span>
                      <span className="text-[11px] text-[#38BDF8] tabular-nums">
                        {t.rowCount} {t.rowCount === 1 ? 'row' : 'rows'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Indexes */}
            <div>
              <div className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.14em] text-[#64748B]">
                <span className="inline-flex items-center gap-1">
                  <Layers className="h-3 w-3" aria-hidden="true" />
                  B-Tree Indexes
                </span>
                <span className="tabular-nums">{simState.indexes.length}</span>
              </div>
              <div className="space-y-1">
                {simState.indexes.map((idx) => (
                  <div
                    key={`${idx.table}-${idx.name}`}
                    className="flex items-center justify-between rounded border border-[#1E222D] bg-[#0D0F14] px-2.5 py-1.5 font-mono text-[11px]"
                  >
                    <span className="truncate text-[#CBD5E1]">{idx.name}</span>
                    <span className="ml-2 shrink-0 text-[#64748B]">
                      {idx.table}({idx.columns.join(', ')})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* KV Entries */}
            <div className="flex-1">
              <div className="mb-2 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.14em] text-[#64748B]">
                <span>DashMap KV Store</span>
                <span className="tabular-nums">{simState.kvKeyCount} keys</span>
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                {simState.kvEntries.length === 0 ? (
                  <p className="font-mono text-[11px] text-[#64748B]">Store is empty.</p>
                ) : (
                  simState.kvEntries.slice(0, 8).map((entry) => (
                    <div
                      key={entry.key}
                      className="flex items-center justify-between gap-2 rounded border border-[#1E222D] bg-[#0D0F14] px-2.5 py-1 font-mono text-[11px]"
                    >
                      <span className="truncate text-[#FF7340]">{entry.key}</span>
                      <span className="truncate text-[#94A3B8]">{entry.value}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Plan Cache & Telemetry */}
            <div className="border-t border-[#232732] pt-3">
              <div className="grid grid-cols-3 gap-2 text-center font-mono">
                <div className="rounded border border-[#1E222D] bg-[#0D0F14] py-2">
                  <div className="text-xs font-semibold text-[#F1F5F9] tabular-nums">
                    {simState.planCacheSize}/{simState.planCacheCapacity}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#64748B]">Plan LRU</div>
                </div>
                <div className="rounded border border-[#1E222D] bg-[#0D0F14] py-2">
                  <div className="text-xs font-semibold text-[#38BDF8] tabular-nums">
                    {simState.stats.sqlStatements}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#64748B]">SQL Ops</div>
                </div>
                <div className="rounded border border-[#1E222D] bg-[#0D0F14] py-2">
                  <div className="text-xs font-semibold text-[#FF7340] tabular-nums">
                    {simState.stats.kvReads + simState.stats.kvWrites}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#64748B]">KV Ops</div>
                </div>
              </div>
              <p className="mt-2.5 font-mono text-[10.5px] leading-snug text-[#64748B]">
                Simulated timings reflect published benchmark medians—not browser execution time.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

export default PlaygroundSection;

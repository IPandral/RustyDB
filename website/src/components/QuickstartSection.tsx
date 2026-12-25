import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Check, Copy, FileCode2, Info } from 'lucide-react';
import { QUICKSTART_TABS, type QuickstartTab } from '../data/rustydb';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E85D2A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0B0E]';

/* ---------- Lightweight, dependency-free syntax tinting ---------- */

const KEYWORDS: Record<string, RegExp> = {
  rust: /\b(use|fn|let|mut|if|else|match|return|pub|struct|impl|dyn|Box|Ok|Err|Some|None|Result|String)\b/g,
  python: /\b(import|from|as|for|in|def|return|print|True|False|None|with)\b/g,
  bash: /^(\s*)(git|cd|cargo|docker|curl|mysql|export)\b/g,
};

const STRING_RE = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/;

function tintKeywords(segment: string, language: string, keyPrefix: string): ReactNode[] {
  const re = KEYWORDS[language];
  if (!re) return [segment];
  const out: ReactNode[] = [];
  let last = 0;
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(segment)) !== null) {
    const full = m[0];
    const lead = language === 'bash' ? (m[1] ?? '') : '';
    const word = language === 'bash' ? (m[2] ?? full) : full;
    const start = m.index + lead.length;
    if (start > last) out.push(segment.slice(last, start));
    out.push(
      <span key={`${keyPrefix}-k${m.index}`} className={language === 'bash' ? 'text-[#38BDF8]' : 'text-[#FF7340]'}>
        {word}
      </span>,
    );
    last = start + word.length;
    if (full.length === 0) re.lastIndex += 1;
  }
  if (last < segment.length) out.push(segment.slice(last));
  return out;
}

function findCommentStart(code: string, language: string): number {
  if (language === 'rust') return code.indexOf('//');
  // bash / python: '#' at line start or preceded by whitespace
  for (let i = 0; i < code.length; i += 1) {
    if (code[i] === '#' && (i === 0 || /\s/.test(code[i - 1]))) return i;
  }
  return -1;
}

function highlightLine(line: string, language: string, lineKey: string): ReactNode[] {
  const nodes: ReactNode[] = [];

  // mysql> prompt (shell transcripts)
  let rest = line;
  const promptMatch = /^(mysql>)(\s?)/.exec(rest);
  if (promptMatch) {
    nodes.push(
      <span key={`${lineKey}-prompt`} className="select-none text-[#38BDF8]">
        {promptMatch[0]}
      </span>,
    );
    rest = rest.slice(promptMatch[0].length);
  }

  const parts = rest.split(STRING_RE);
  let commented = false;
  parts.forEach((part, idx) => {
    const key = `${lineKey}-${idx}`;
    if (commented) {
      nodes.push(
        <span key={key} className="italic text-[#64748B]">
          {part}
        </span>,
      );
      return;
    }
    const isString = idx % 2 === 1;
    if (isString) {
      nodes.push(
        <span key={key} className="text-[#34D399]">
          {part}
        </span>,
      );
      return;
    }
    const c = findCommentStart(part, language);
    if (c >= 0) {
      nodes.push(...tintKeywords(part.slice(0, c), language, key));
      nodes.push(
        <span key={`${key}-c`} className="italic text-[#64748B]">
          {part.slice(c)}
        </span>,
      );
      commented = true;
      return;
    }
    nodes.push(...tintKeywords(part, language, key));
  });
  return nodes;
}

/* ---------- Clipboard ---------- */

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall back below */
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

const LANGUAGE_LABEL: Record<string, string> = { bash: 'Bash', python: 'Python', rust: 'Rust' };

function CodePanel({ tab }: { tab: QuickstartTab }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);
  const lines = tab.code.split('\n');

  useEffect(() => {
    setCopied(false);
  }, [tab.id]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const onCopy = async () => {
    const ok = await copyText(tab.code);
    if (!ok) return;
    setCopied(true);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-[#232732] bg-[#111318]">
      <div className="flex items-center justify-between gap-3 border-b border-[#232732] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <FileCode2 className="h-4 w-4 shrink-0 text-[#E85D2A]" aria-hidden="true" />
          <span className="truncate font-mono text-xs text-[#E2E8F0]">{tab.filename}</span>
          <span className="hidden rounded border border-[#232732] bg-[#0D0F14] px-1.5 py-0.5 font-mono text-[10.5px] text-[#64748B] sm:inline">
            {LANGUAGE_LABEL[tab.language] ?? tab.language}
          </span>
        </div>
        <button
          type="button"
          onClick={onCopy}
          aria-label={copied ? 'Code copied to clipboard' : `Copy ${tab.label} code`}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${focusRing} ${
            copied
              ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#34D399]'
              : 'border-[#232732] bg-[#171A21] text-[#94A3B8] hover:border-[#323846] hover:text-[#F1F5F9]'
          }`}
        >
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>

      <pre className="max-h-[460px] overflow-auto bg-[#171A21] py-4 font-mono text-[12.5px] leading-[1.75] sm:text-[13px]">
        <code className="grid min-w-max">
          {lines.map((line, i) => (
            <span key={`${tab.id}-${i}`} className="grid grid-cols-[3rem_1fr] hover:bg-[#1C2029]">
              <span aria-hidden="true" className="select-none pr-4 text-right text-[#3A4152] tabular-nums">
                {i + 1}
              </span>
              <span className="whitespace-pre pr-6 text-[#CBD5E1]">{line.length > 0 ? highlightLine(line, tab.language, `${tab.id}-${i}`) : ' '}</span>
            </span>
          ))}
        </code>
      </pre>

      <div className="flex items-start gap-2.5 border-t border-[#232732] bg-[#111318] px-4 py-3">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#38BDF8]" aria-hidden="true" />
        <p className="text-[13px] leading-relaxed text-[#94A3B8]">{tab.note}</p>
      </div>
    </div>
  );
}

export function QuickstartSection() {
  const [activeIdx, setActiveIdx] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const active = QUICKSTART_TABS[activeIdx];

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const n = QUICKSTART_TABS.length;
    let next = idx;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % n;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    else return;
    e.preventDefault();
    setActiveIdx(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <section id="quickstart" aria-labelledby="quickstart-heading" className="scroll-mt-20 border-b border-[#232732] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
          <div>
            <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-[#E85D2A]">
              <span aria-hidden="true" className="h-1.5 w-1.5 bg-[#E85D2A]" />
              Quick Start
            </p>
            <h2 id="quickstart-heading" className="mt-4 font-display text-3xl font-semibold tracking-tight text-[#F8FAFC] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
              Running in under a minute. <span className="text-[#94A3B8]">Any client you already have.</span>
            </h2>
          </div>
          <p className="max-w-xl text-base leading-relaxed text-[#94A3B8] lg:justify-self-end">
            Build from source, run the hardened Docker image, or connect with standard MySQL 8 drivers, plain HTTPS, or the
            embedded Rust crate.
          </p>
        </div>

        <div className="mt-12 grid gap-4 lg:grid-cols-[240px_1fr]">
          <div
            role="tablist"
            aria-label="Quick start options"
            aria-orientation="vertical"
            className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0"
          >
            {QUICKSTART_TABS.map((tab, idx) => {
              const selected = idx === activeIdx;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`qs-tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`qs-panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveIdx(idx)}
                  onKeyDown={(e) => onKeyDown(e, idx)}
                  className={`relative flex shrink-0 items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left text-sm font-medium whitespace-nowrap transition-colors ${focusRing} ${
                    selected
                      ? 'border-[#323846] bg-[#171A21] text-[#F8FAFC]'
                      : 'border-transparent text-[#94A3B8] hover:border-[#232732] hover:bg-[#111318] hover:text-[#E2E8F0]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-[#E85D2A]' : 'bg-[#323846]'}`} />
                    {tab.label}
                  </span>
                  <span className="hidden font-mono text-[10.5px] text-[#64748B] lg:inline">{tab.language}</span>
                </button>
              );
            })}
          </div>

          <div role="tabpanel" id={`qs-panel-${active.id}`} aria-labelledby={`qs-tab-${active.id}`} className="min-w-0">
            <CodePanel tab={active} />
          </div>
        </div>
      </div>
    </section>
  );
}

export default QuickstartSection;

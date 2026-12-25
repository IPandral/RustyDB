import { Cable, Check, Globe, HardDrive, ShieldCheck, TableProperties, Zap, type LucideIcon } from 'lucide-react';
import { FEATURES, type FeatureItem } from '../data/rustydb';
import { KV_BENCHMARKS } from '../data/benchmarks';

const ICONS: Record<string, LucideIcon> = {
  'kv-core': Zap,
  'sql-engine': TableProperties,
  'mysql-wire': Cable,
  'rest-api': Globe,
  persistence: HardDrive,
  security: ShieldCheck,
};

interface AccentStyle {
  text: string;
  hairline: string;
  pill: string;
  iconWrap: string;
  check: string;
}

const ACCENTS: Record<FeatureItem['accent'], AccentStyle> = {
  rust: {
    text: 'text-[#FF7340]',
    hairline: 'from-[#E85D2A] via-[#E85D2A]/40',
    pill: 'border-[#E85D2A]/30 bg-[#E85D2A]/10 text-[#FF7340]',
    iconWrap: 'border-[#E85D2A]/25 bg-[#E85D2A]/10 text-[#FF7340]',
    check: 'text-[#E85D2A]',
  },
  cyan: {
    text: 'text-[#38BDF8]',
    hairline: 'from-[#38BDF8] via-[#38BDF8]/40',
    pill: 'border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#7DD3FC]',
    iconWrap: 'border-[#38BDF8]/25 bg-[#38BDF8]/10 text-[#38BDF8]',
    check: 'text-[#38BDF8]',
  },
  emerald: {
    text: 'text-[#34D399]',
    hairline: 'from-[#34D399] via-[#34D399]/40',
    pill: 'border-[#34D399]/30 bg-[#34D399]/10 text-[#6EE7B7]',
    iconWrap: 'border-[#34D399]/25 bg-[#34D399]/10 text-[#34D399]',
    check: 'text-[#34D399]',
  },
  amber: {
    text: 'text-[#F59E0B]',
    hairline: 'from-[#F59E0B] via-[#F59E0B]/40',
    pill: 'border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#FCD34D]',
    iconWrap: 'border-[#F59E0B]/25 bg-[#F59E0B]/10 text-[#F59E0B]',
    check: 'text-[#F59E0B]',
  },
};

/** Bento layout: wide KV hero card, then a row of three, then a full-width closing card. */
const SPANS: Record<string, string> = {
  'kv-core': 'md:col-span-2 lg:col-span-2',
  'sql-engine': 'lg:col-span-1',
  'mysql-wire': 'lg:col-span-1',
  'rest-api': 'lg:col-span-1',
  persistence: 'lg:col-span-1',
  security: 'md:col-span-2 lg:col-span-3',
};

function KvLatencyPanel() {
  const maxLog = Math.log10(Math.max(...KV_BENCHMARKS.map((r) => r.medianNs)));
  return (
    <figure className="rounded-lg border border-[#232732] bg-[#0D0F14] p-4">
      <figcaption className="mb-3 flex items-center justify-between font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#64748B]">
        <span>Embedded KV latency</span>
        <span>median · log scale</span>
      </figcaption>
      <ul className="space-y-3">
        {KV_BENCHMARKS.map((row) => {
          const pct = Math.max(8, (Math.log10(row.medianNs) / maxLog) * 100);
          return (
            <li key={row.operation}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-xs text-[#CBD5E1]">{row.operation}</span>
                <span className="shrink-0 font-mono text-xs text-[#F1F5F9] tabular-nums">{row.median}</span>
              </div>
              <div className="mt-1.5 h-1 rounded-full bg-[#171A21]" aria-hidden="true">
                <div className="h-1 rounded-full bg-gradient-to-r from-[#FF7340] to-[#E85D2A]" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1 font-mono text-[10.5px] text-[#64748B]">
                p95 {row.p95} · {row.detail}
              </p>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

function FeatureCard({ feature }: { feature: FeatureItem }) {
  const Icon = ICONS[feature.id] ?? Zap;
  const accent = ACCENTS[feature.accent];
  const isWideKv = feature.id === 'kv-core';
  const isFullWidth = feature.id === 'security';

  return (
    <article
      aria-labelledby={`feature-${feature.id}-title`}
      className={`group relative flex flex-col overflow-hidden rounded-xl border border-[#232732] bg-[#111318] p-6 transition-colors hover:border-[#323846] sm:p-7 ${SPANS[feature.id] ?? ''}`}
    >
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r ${accent.hairline} to-transparent`} />

      <div className={isWideKv ? 'grid gap-7 lg:grid-cols-[1.15fr_1fr]' : isFullWidth ? 'grid gap-7 lg:grid-cols-[1.2fr_1fr] lg:items-center' : 'flex flex-1 flex-col'}>
        <div className="flex flex-col">
          <div className="flex items-start justify-between gap-3">
            <span className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border ${accent.iconWrap}`}>
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums ${accent.pill}`}>
              {feature.metric}
            </span>
          </div>

          <p className={`mt-6 font-mono text-[11px] uppercase tracking-[0.16em] ${accent.text}`}>{feature.tag}</p>
          <h3 id={`feature-${feature.id}-title`} className="mt-2 font-display text-xl font-semibold text-[#F8FAFC] sm:text-[1.35rem]">
            {feature.title}
          </h3>
          <p className="mt-3 text-sm leading-relaxed text-[#94A3B8]">{feature.description}</p>

          {!isFullWidth ? (
            <ul className="mt-5 space-y-2.5 border-t border-[#232732] pt-5">
              {feature.highlights.map((h) => (
                <li key={h} className="flex items-start gap-2.5 text-[13px] leading-snug text-[#CBD5E1]">
                  <Check className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${accent.check}`} aria-hidden="true" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {isWideKv ? <KvLatencyPanel /> : null}

        {isFullWidth ? (
          <ul className="grid gap-px overflow-hidden rounded-lg border border-[#232732] bg-[#232732]">
            {feature.highlights.map((h) => (
              <li key={h} className="flex items-start gap-3 bg-[#0D0F14] px-4 py-3.5 text-[13px] leading-snug text-[#CBD5E1]">
                <Check className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${accent.check}`} aria-hidden="true" />
                <span>{h}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </article>
  );
}

export function FeaturesSection() {
  return (
    <section id="features" aria-labelledby="features-heading" className="scroll-mt-20 border-b border-[#232732] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-end">
          <div>
            <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-[#E85D2A]">
              <span aria-hidden="true" className="h-1.5 w-1.5 bg-[#E85D2A]" />
              Features
            </p>
            <h2 id="features-heading" className="mt-4 font-display text-3xl font-semibold tracking-tight text-[#F8FAFC] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
              Two engines. One binary.
              <br className="hidden sm:block" /> <span className="text-[#94A3B8]">Zero external runtime dependencies.</span>
            </h2>
          </div>
          <p className="max-w-xl text-base leading-relaxed text-[#94A3B8] lg:justify-self-end">
            A lock-free key-value core and an indexed relational engine share one process, one TLS identity, and one
            durable write-ahead log pipeline — reachable over MySQL wire, HTTPS, or the embedded Rust API.
          </p>
        </div>

        <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <FeatureCard key={feature.id} feature={feature} />
          ))}
        </div>
      </div>
    </section>
  );
}

export default FeaturesSection;

import { ExternalLink, ShieldAlert } from 'lucide-react';
import { PROJECT_LINKS } from '../data/rustydb';
import { useLatestRelease } from '../context/ReleaseContext';
import { RustyDBLogo } from './Logo';

export function Footer() {
  const release = useLatestRelease();

  const navColumns = [
    {
      title: 'Explore',
      links: [
        { label: 'Capabilities', href: '#features', external: false },
        { label: 'Interactive REPL', href: '#playground', external: false },
        { label: 'Architecture', href: '#architecture', external: false },
        { label: 'Benchmarks', href: '#benchmarks', external: false },
        { label: 'Quick Start', href: '#quickstart', external: false },
        { label: 'Reference Docs', href: '#docs', external: false },
      ],
    },
    {
      title: 'Project',
      links: [
        { label: `Download Latest (${release.version})`, href: release.downloadUrl, external: true },
        { label: `Release Notes (${release.version})`, href: release.releaseUrl, external: true },
        { label: 'All GitHub Releases', href: release.releasesUrl, external: true },
        { label: 'GitHub Repository', href: PROJECT_LINKS.repo, external: true },
        { label: '22-Workload Benchmarks CSV', href: PROJECT_LINKS.benchmarksCsv, external: true },
        { label: 'Docker CI Workflow', href: PROJECT_LINKS.dockerWorkflow, external: true },
      ],
    },
    {
      title: 'Trust & Legal',
      links: [
        { label: 'Apache-2.0 License', href: PROJECT_LINKS.license, external: true },
        { label: 'Private Security Advisory', href: PROJECT_LINKS.security, external: true },
        { label: 'Issue Tracker', href: PROJECT_LINKS.issues, external: true },
        { label: 'Full README', href: PROJECT_LINKS.readme, external: true },
      ],
    },
  ] as const;

  return (
    <footer className="border-t border-[#232732] bg-[#07080B]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          {/* Brand column */}
          <div className="max-w-sm">
            <a href="#top" className="inline-flex items-center focus-visible:outline-2 focus-visible:outline-[#E85D2A]">
              <RustyDBLogo size={32} showWordmark />
            </a>
            <p className="mt-4 text-sm leading-relaxed text-[#94A3B8]">
              A lightweight, memory-first database written in Rust combining a lock-free Key-Value store, an advanced
              MySQL-dialect SQL engine, native MySQL wire protocol v10 over TLS, and crash-safe WAL persistence.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-lg border border-[#232732] bg-[#111318] px-3 py-2 text-xs text-[#94A3B8]">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" aria-hidden="true" />
              <span>
                Found a vulnerability?{' '}
                <a
                  href={PROJECT_LINKS.security}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-[#F1F5F9] underline decoration-[#E85D2A]/60 underline-offset-2 hover:text-[#FF7340]"
                >
                  Report privately
                </a>
              </span>
            </div>
          </div>

          {/* Link columns */}
          {navColumns.map((col) => (
            <div key={col.title}>
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#64748B]">
                {col.title}
              </h3>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      target={link.external ? '_blank' : undefined}
                      rel={link.external ? 'noreferrer' : undefined}
                      className="inline-flex items-center gap-1.5 text-sm text-[#94A3B8] transition-colors hover:text-[#F1F5F9]"
                    >
                      <span>{link.label}</span>
                      {link.external && <ExternalLink className="h-3 w-3 text-[#64748B]" aria-hidden="true" />}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom bar */}
        <div className="mt-12 flex flex-col gap-3 border-t border-[#1C202B] pt-6 text-xs text-[#64748B] sm:flex-row sm:items-center sm:justify-between">
          <p>
            Built by <span className="text-[#CBD5E1]">{PROJECT_LINKS.author}</span> · Licensed under{' '}
            <a
              href={PROJECT_LINKS.license}
              target="_blank"
              rel="noreferrer"
              className="text-[#CBD5E1] hover:text-[#FF7340]"
            >
              {PROJECT_LINKS.licenseName}
            </a>
            .
          </p>
          <p className="font-mono text-[11px]">
            {PROJECT_LINKS.rustEdition} · {release.version} · MySQL Wire :3307 · HTTPS REST :8080
          </p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;

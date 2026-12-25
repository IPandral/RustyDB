import { useEffect, useState } from 'react';
import { Download, Github, Menu, X, ArrowUpRight } from 'lucide-react';
import { RustyDBLogo } from './Logo';
import { PROJECT_LINKS } from '../data/rustydb';
import { useLatestRelease } from '../context/ReleaseContext';

interface NavLink {
  label: string;
  href: string;
  id: string;
}

const NAV_LINKS: NavLink[] = [
  { label: 'Features', href: '#features', id: 'features' },
  { label: 'Playground', href: '#playground', id: 'playground' },
  { label: 'Architecture', href: '#architecture', id: 'architecture' },
  { label: 'Benchmarks', href: '#benchmarks', id: 'benchmarks' },
  { label: 'Quick Start', href: '#quickstart', id: 'quickstart' },
  { label: 'Docs', href: '#docs', id: 'docs' },
];

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E85D2A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0B0E]';

export function Navbar() {
  const release = useLatestRelease();
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string>('');
  const [scrolled, setScrolled] = useState(false);

  // Subtle elevation once the page scrolls.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Highlight the section currently in view.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) setActiveId(visible[0].target.id);
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0 },
    );
    NAV_LINKS.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  // Close the drawer on Escape, lock body scroll while open, close on desktop resize.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 1024) setOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  return (
    <header
      className={`sticky top-0 z-50 border-b border-[#232732] bg-[#0A0B0E]/85 backdrop-blur-md transition-shadow ${
        scrolled ? 'shadow-[0_8px_24px_-12px_rgba(0,0,0,0.6)]' : ''
      }`}
    >
      <nav aria-label="Primary" className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <a href="#top" className={`rounded-md ${focusRing}`} aria-label="RustyDB home">
            <RustyDBLogo size={30} showWordmark title="" />
          </a>
          <a
            href={release.releaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`hidden items-center gap-1.5 rounded-full border border-[#E85D2A]/35 bg-[#E85D2A]/10 px-2 py-0.5 font-mono text-[11px] font-medium text-[#FF7340] transition-colors hover:border-[#E85D2A]/60 hover:bg-[#E85D2A]/15 sm:inline-flex ${focusRing}`}
            aria-label={`${release.version} release notes on GitHub`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" aria-hidden="true" />
            {release.version}
          </a>
        </div>

        <ul className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => {
            const active = activeId === link.id;
            return (
              <li key={link.id}>
                <a
                  href={link.href}
                  aria-current={active ? 'true' : undefined}
                  className={`relative rounded-md px-3 py-2 text-sm font-medium transition-colors ${focusRing} ${
                    active ? 'text-[#F1F5F9]' : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  {link.label}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-3 -bottom-[13px] h-px bg-[#E85D2A] transition-opacity ${active ? 'opacity-100' : 'opacity-0'}`}
                  />
                </a>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-2">
          <a
            href={release.downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`hidden items-center gap-1.5 rounded-md bg-[#E85D2A] px-3 py-1.5 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#FF7340] md:inline-flex ${focusRing}`}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download</span>
          </a>
          <a
            href={PROJECT_LINKS.repo}
            target="_blank"
            rel="noopener noreferrer"
            className={`hidden items-center gap-2 rounded-md border border-[#232732] bg-[#111318] px-3 py-1.5 text-sm font-medium text-[#F1F5F9] transition-colors hover:border-[#323846] hover:bg-[#171A21] sm:inline-flex ${focusRing}`}
          >
            <Github className="h-4 w-4" aria-hidden="true" />
            <span>GitHub</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#232732] bg-[#111318] text-[#F1F5F9] transition-colors hover:border-[#323846] lg:hidden ${focusRing}`}
          >
            {open ? <X className="h-4.5 w-4.5" aria-hidden="true" /> : <Menu className="h-4.5 w-4.5" aria-hidden="true" />}
          </button>
        </div>
      </nav>

      {/* Mobile drawer */}
      <div
        id="mobile-nav"
        hidden={!open}
        className="fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto border-t border-[#232732] bg-[#0A0B0E] lg:hidden"
      >
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          <ul className="divide-y divide-[#232732] border-y border-[#232732]">
            {NAV_LINKS.map((link) => (
              <li key={link.id}>
                <a
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className={`flex items-center justify-between py-4 font-display text-lg font-medium transition-colors ${focusRing} ${
                    activeId === link.id ? 'text-[#FF7340]' : 'text-[#F1F5F9] hover:text-[#FF7340]'
                  }`}
                >
                  {link.label}
                  <span className="font-mono text-xs text-[#64748B]">{link.href}</span>
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-6 grid gap-3">
            <a
              href={release.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center justify-center gap-2 rounded-md bg-[#E85D2A] px-4 py-3 text-sm font-semibold text-[#0A0B0E] transition-colors hover:bg-[#FF7340] ${focusRing}`}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download {release.version}
            </a>
            <a
              href={release.releaseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center justify-center gap-2 rounded-md border border-[#232732] px-4 py-3 font-mono text-xs text-[#94A3B8] transition-colors hover:border-[#323846] hover:text-[#F1F5F9] ${focusRing}`}
            >
              Release Notes · {release.version} · {release.publishedDate}
            </a>
            <a
              href={PROJECT_LINKS.repo}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center justify-center gap-2 rounded-md border border-[#232732] bg-[#111318] px-4 py-3 text-sm font-medium text-[#F1F5F9] transition-colors hover:border-[#323846] ${focusRing}`}
            >
              <Github className="h-4 w-4" aria-hidden="true" />
              View on GitHub
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Navbar;

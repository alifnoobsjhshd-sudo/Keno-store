import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  Globe,
  List,
  Mail,
  MessageCircle,
  Phone,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { KENO_LOGO_URL } from '../data/catalog';
import {
  STORE_CONTACT,
  TERMS_META,
  TERMS_SECTIONS,
  type TermsSectionItem,
  type TermsTopic,
} from '../data/terms';

interface TermsPageProps {
  onBackToStore: () => void;
  onScrollTop?: () => void;
}

const TOPIC_FILTERS: { id: TermsTopic; label: string }[] = [
  { id: 'all', label: 'All Sections' },
  { id: 'orders', label: 'Orders & Payment' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'returns', label: 'Returns & Refunds' },
  { id: 'legal', label: 'Privacy & Legal' },
];

export function TermsPage({ onBackToStore, onScrollTop }: TermsPageProps) {
  const [topic, setTopic] = useState<TermsTopic>('all');
  const [query, setQuery] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [activeId, setActiveId] = useState<string>('section-1');
  const [tocOpenMobile, setTocOpenMobile] = useState(false);
  const [copiedSectionId, setCopiedSectionId] = useState<string | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredSections = useMemo(() => {
    return TERMS_SECTIONS.filter((sec) => {
      if (topic !== 'all' && sec.topic !== topic) return false;
      if (!normalizedQuery) return true;
      const haystack = [
        String(sec.number),
        sec.title,
        sec.intro ?? '',
        sec.outro ?? '',
        ...(sec.bullets ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [topic, normalizedQuery]);

  const toggleSection = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => setCollapsedIds(new Set());
  const collapseAll = () => setCollapsedIds(new Set(TERMS_SECTIONS.map((s) => s.id)));

  const jumpToSection = (id: string) => {
    setActiveId(id);
    setTocOpenMobile(false);
    setTopic('all');
    setQuery('');
    setCollapsedIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    window.requestAnimationFrame(() => {
      const el = document.getElementById(id);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleCopyLink = async (sec: TermsSectionItem) => {
    const shareUrl = `${window.location.origin}/terms#${sec.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedSectionId(sec.id);
      window.setTimeout(() => {
        setCopiedSectionId((curr) => (curr === sec.id ? null : curr));
      }, 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0b11] text-slate-100 print:bg-white print:text-black">
      {/* Top Sticky Documentary Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0a0b11]/85 backdrop-blur-2xl print:hidden">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToStore}
              className="group glass-btn glass-btn-night inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899]"
            >
              <ArrowLeft className="h-4 w-4 group-hover:-translate-x-0.5" />
              <span>Store</span>
            </button>

            <div className="hidden items-center gap-2 sm:flex min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#fdeaf2]">
                <img
                  src={KENO_LOGO_URL}
                  alt="KenoStores"
                  referrerPolicy="no-referrer"
                  className="h-6 w-6 object-contain mix-blend-multiply"
                />
              </span>
              <span className="truncate font-display text-sm font-bold text-white">
                Terms &amp; Conditions
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href={STORE_CONTACT.termsFileUrl}
              download="KenoStores_Terms_and_Conditions.txt"
              className="glass-btn glass-btn-blue-liquid inline-flex shrink-0 min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold leading-none whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Download .txt</span>
            </a>

            <button
              type="button"
              onClick={() => window.print()}
              className="glass-btn glass-btn-night inline-flex shrink-0 min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold leading-none whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Print</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        {/* Documentary Title Block */}
        <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-[#121521] via-[#0f121c] to-[#161020] p-6 sm:p-10 print:border-0 print:bg-white print:p-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-400 print:text-slate-600">
            <span>{TERMS_META.business}</span>
            <span aria-hidden="true">·</span>
            <span>Effective {TERMS_META.effectiveDate}</span>
            <span aria-hidden="true">·</span>
            <a
              href={TERMS_META.website}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#93c5fd] hover:underline print:text-black"
            >
              {STORE_CONTACT.websiteLabel}
            </a>
          </div>

          <h1 className="font-display mt-3 text-[clamp(2rem,4.4vw,3.4rem)] font-extrabold leading-[1.03] tracking-[-0.03em] text-white [text-wrap:balance] print:text-black">
            Terms and Conditions
          </h1>

          <p className="mt-4 max-w-[70ch] text-sm leading-relaxed text-slate-300 sm:text-base print:text-slate-800">
            {TERMS_META.preamble}
          </p>

          {/* Key Reading Highlights derived strictly from attached document */}
          <div className="mt-7 grid grid-cols-1 gap-3 border-t border-white/10 pt-6 sm:grid-cols-3 print:border-slate-300">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#f472b6] print:text-black">
                Payment Policy
              </p>
              <p className="mt-1 text-sm font-semibold text-white print:text-black">
                Cash on Delivery + advance delivery fee
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#60a5fa] print:text-black">
                Delivery Estimates
              </p>
              <p className="mt-1 text-sm font-semibold text-white tabular-nums print:text-black">
                Dhaka 1–3 days · Outside Dhaka 3–7 days
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-400 print:text-black">
                Issue Reporting
              </p>
              <p className="mt-1 text-sm font-semibold text-white tabular-nums print:text-black">
                Within 72 hours for defective or wrong items
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Search, Topic Filters & Controls */}
        <section className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between print:hidden">
          <div className="-mx-4 flex flex-nowrap items-center gap-2 overflow-x-auto px-4 pb-1.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            {TOPIC_FILTERS.map((item) => {
              const isActive = topic === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTopic(item.id)}
                  className={`glass-btn inline-flex shrink-0 min-h-[38px] items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold leading-none whitespace-nowrap ${
                    isActive ? 'glass-btn-blue-liquid-active' : 'glass-btn-night'
                  }`}
                >
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1 sm:w-64 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search terms (e.g. Dhaka, refund)"
                className="h-9.5 w-full rounded-xl border border-white/15 bg-white/[0.05] pl-9 pr-8 text-xs text-white placeholder-slate-400 focus:border-[#60a5fa] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={expandAll}
              className="glass-btn glass-btn-night inline-flex shrink-0 min-h-[38px] items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold leading-none whitespace-nowrap"
            >
              <span>Expand All</span>
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="glass-btn glass-btn-night inline-flex shrink-0 min-h-[38px] items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold leading-none whitespace-nowrap"
            >
              <span>Collapse All</span>
            </button>
          </div>
        </section>

        {/* Mobile Table of Contents Trigger */}
        <div className="mt-4 lg:hidden print:hidden">
          <button
            type="button"
            onClick={() => setTocOpenMobile((v) => !v)}
            className="glass-btn glass-btn-night flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-left text-xs font-semibold leading-snug"
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <List className="h-4 w-4 shrink-0 text-[#60a5fa]" />
              <span>Jump to Section (22 clauses)</span>
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                tocOpenMobile ? 'rotate-180' : ''
              }`}
            />
          </button>

          {tocOpenMobile && (
            <nav
              className="animate-scale-in mt-2 grid grid-cols-1 gap-1 rounded-2xl border border-white/10 bg-[#121521] p-3 sm:grid-cols-2"
              aria-label="Mobile Table of Contents"
            >
              {TERMS_SECTIONS.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => jumpToSection(sec.id)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-300 hover:bg-white/[0.06] hover:text-white"
                >
                  <span className="w-5 shrink-0 font-bold text-[#60a5fa] tabular-nums">
                    {String(sec.number).padStart(2, '0')}
                  </span>
                  <span className="truncate">{sec.title}</span>
                </button>
              ))}
            </nav>
          )}
        </div>

        {/* Main 2-Column Documentary Layout */}
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 print:block">
          {/* Desktop Sticky Table of Contents */}
          <aside className="hidden lg:col-span-4 lg:block xl:col-span-3 print:hidden">
            <div className="sticky top-24 max-h-[calc(100vh-7.5rem)] overflow-y-auto rounded-2xl border border-white/10 bg-[#10131d] p-4">
              <p className="mb-3 px-2 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Contents ({TERMS_SECTIONS.length})
              </p>
              <nav className="space-y-0.5" aria-label="Terms Table of Contents">
                {TERMS_SECTIONS.map((sec) => {
                  const isActive = activeId === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => jumpToSection(sec.id)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                        isActive
                          ? 'bg-[#2563eb]/20 font-semibold text-white'
                          : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
                      }`}
                    >
                      <span
                        className={`w-5 shrink-0 text-[11px] font-bold tabular-nums ${
                          isActive ? 'text-[#60a5fa]' : 'text-slate-500'
                        }`}
                      >
                        {String(sec.number).padStart(2, '0')}
                      </span>
                      <span className="truncate">{sec.title}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </aside>

          {/* Documentary Clauses Column */}
          <div className="space-y-4 lg:col-span-8 xl:col-span-9 print:space-y-6">
            {filteredSections.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#10131d] px-6 py-12 text-center">
                <p className="font-display text-lg font-bold text-white">
                  No matching clauses
                </p>
                <p className="mt-1 text-sm text-slate-400">
                  Clear your filter or try a different keyword.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTopic('all');
                    setQuery('');
                  }}
                  className="glass-btn glass-btn-blue-liquid mt-4 inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl px-5 py-2 text-xs font-bold leading-none whitespace-nowrap"
                >
                  <span>Show All Sections</span>
                </button>
              </div>
            ) : (
              filteredSections.map((sec) => {
                const isOpen = !collapsedIds.has(sec.id);
                return (
                  <article
                    key={sec.id}
                    id={sec.id}
                    className="scroll-mt-24 rounded-2xl border border-white/10 bg-[#10131d] transition-colors hover:border-white/20 print:break-inside-avoid print:border-slate-200 print:bg-white"
                  >
                    <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
                      <button
                        type="button"
                        onClick={() => {
                          toggleSection(sec.id);
                          setActiveId(sec.id);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none"
                        aria-expanded={isOpen}
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] font-display text-xs font-bold text-[#93c5fd] tabular-nums print:bg-slate-100 print:text-black">
                          {String(sec.number).padStart(2, '0')}
                        </span>
                        <h2 className="font-display text-base font-bold tracking-[-0.015em] text-white sm:text-lg print:text-black">
                          {sec.title}
                        </h2>
                      </button>

                      <div className="flex shrink-0 items-center gap-1 print:hidden">
                        <button
                          type="button"
                          onClick={() => handleCopyLink(sec)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white"
                          aria-label={`Copy link to section ${sec.number}`}
                          title="Copy section link"
                        >
                          {copiedSectionId === sec.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSection(sec.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white"
                          aria-label={isOpen ? 'Collapse section' : 'Expand section'}
                        >
                          <ChevronDown
                            className={`h-4 w-4 transition-transform duration-200 ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-white/[0.07] px-5 py-5 text-sm leading-relaxed text-slate-300 sm:px-6 print:border-slate-200 print:text-slate-800">
                        {sec.intro && <p className="max-w-[74ch]">{sec.intro}</p>}

                        {sec.bullets && sec.bullets.length > 0 && (
                          <ul
                            className={`${
                              sec.intro ? 'mt-4' : ''
                            } space-y-2.5 pl-4 text-slate-300 print:text-slate-800`}
                          >
                            {sec.bullets.map((line, idx) => (
                              <li
                                key={idx}
                                className="max-w-[72ch] list-disc marker:text-[#f472b6]"
                              >
                                {line}
                              </li>
                            ))}
                          </ul>
                        )}

                        {sec.isContactSection && (
                          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <a
                              href={STORE_CONTACT.phoneHref}
                              className="glass-btn glass-btn-blue-liquid flex min-h-[44px] items-center gap-2.5 rounded-xl px-4 py-2.5 text-xs font-bold leading-snug"
                            >
                              <Phone className="h-4 w-4 shrink-0" />
                              <span className="tabular-nums">{STORE_CONTACT.phoneDisplay}</span>
                            </a>
                            <a
                              href={STORE_CONTACT.whatsappHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="glass-btn glass-btn-night flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold leading-snug"
                            >
                              <span className="inline-flex items-center gap-2">
                                <MessageCircle className="h-4 w-4 shrink-0 text-emerald-400" />
                                <span>WhatsApp</span>
                              </span>
                              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                            </a>
                            <a
                              href={STORE_CONTACT.facebookHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="glass-btn glass-btn-rose flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs font-bold leading-snug"
                            >
                              <span>Facebook</span>
                              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                            </a>
                            <a
                              href={STORE_CONTACT.emailHref}
                              className="glass-btn glass-btn-night flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold leading-snug"
                            >
                              <Mail className="h-4 w-4 shrink-0 text-[#f472b6]" />
                              <span className="break-all">{STORE_CONTACT.email}</span>
                            </a>
                            <a
                              href={STORE_CONTACT.instagramHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="glass-btn glass-btn-night flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold leading-snug"
                            >
                              <span className="break-words">Instagram {STORE_CONTACT.instagramLabel}</span>
                              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                            </a>
                            <a
                              href={STORE_CONTACT.tiktokHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="glass-btn glass-btn-night flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold leading-snug"
                            >
                              <span className="break-words">TikTok {STORE_CONTACT.tiktokLabel}</span>
                              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                            </a>
                            <a
                              href={STORE_CONTACT.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="glass-btn glass-btn-night flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold leading-snug sm:col-span-2"
                            >
                              <span className="inline-flex min-w-0 items-center gap-2">
                                <Globe className="h-4 w-4 shrink-0 text-[#60a5fa]" />
                                <span className="break-all">{STORE_CONTACT.website}</span>
                              </span>
                              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                            </a>
                          </div>
                        )}

                        {sec.outro && (
                          <p className="mt-4 max-w-[74ch] font-medium text-slate-200 print:text-slate-900">
                            {sec.outro}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}

            {/* End Navigation Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#10131d] px-5 py-4 print:hidden">
              <button
                type="button"
                onClick={onBackToStore}
                className="group glass-btn glass-btn-blue-liquid-active inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold leading-none whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4 shrink-0 group-hover:-translate-x-0.5" />
                <span>Back to Keno Store</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onScrollTop) onScrollTop();
                  else window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="glass-btn glass-btn-night inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold leading-none whitespace-nowrap"
              >
                <ArrowUp className="h-4 w-4 shrink-0" />
                <span>Back to Top</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

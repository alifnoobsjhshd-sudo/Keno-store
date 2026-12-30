import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  FileText,
  Mail,
  MessageCircle,
  Phone,
} from 'lucide-react';
import { KENO_LOGO_URL } from '../data/catalog';
import { STORE_CONTACT } from '../data/terms';

interface FooterSectionProps {
  onOpenTerms: () => void;
  onOpenAdmin: () => void;
}

export function FooterSection({ onOpenTerms, onOpenAdmin }: FooterSectionProps) {
  const [copiedPhone, setCopiedPhone] = useState(false);

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(STORE_CONTACT.phoneDisplay);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <footer
      id="contact"
      className="relative w-full border-t border-white/10 bg-[#06070c] px-5 py-16 text-white sm:px-8 sm:py-20 lg:px-12"
      aria-label="Contact Us and Footer"
    >
      <div className="mx-auto max-w-[1440px]">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
          {/* Brand & Legal CTA Column */}
          <div className="lg:col-span-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#fdeaf2]">
                <img
                  src={KENO_LOGO_URL}
                  alt="Keno Stores"
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 object-contain mix-blend-multiply"
                />
              </span>
              <span className="font-display text-2xl font-extrabold tracking-tight text-white">
                Keno<span className="text-[#ec4899]">.</span>
              </span>
            </div>

            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
              Online clothing and fashion store serving customers across Bangladesh. Reach us directly on phone, WhatsApp, or Facebook for orders and inquiries.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenTerms}
                className="group glass-btn glass-btn-blue-liquid-active inline-flex h-11 items-center gap-2 rounded-xl px-5 text-xs font-bold tracking-[0.04em] whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span>Terms &amp; Conditions</span>
              </button>

              <button
                type="button"
                onClick={onOpenAdmin}
                className="glass-btn glass-btn-night inline-flex h-11 items-center rounded-xl px-5 text-xs font-semibold tracking-[0.04em] whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899]"
              >
                Admin
              </button>
            </div>
          </div>

          {/* Contact Details Column */}
          <div className="lg:col-span-7">
            <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-white sm:text-xl">
              Contact Us
            </h2>

            <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              {/* Phone */}
              <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div>
                  <span className="flex items-center gap-2 text-xs font-medium text-slate-400">
                    <Phone className="h-3.5 w-3.5 text-[#60a5fa]" />
                    Phone Number
                  </span>
                  <p className="mt-2 font-display text-base font-bold text-white tabular-nums">
                    {STORE_CONTACT.phoneDisplay}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={STORE_CONTACT.phoneHref}
                    className="glass-btn glass-btn-blue-liquid flex h-9 flex-1 items-center justify-center rounded-lg text-[11px] font-bold tracking-[0.04em] whitespace-nowrap"
                  >
                    Call
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyPhone}
                    className="glass-btn glass-btn-night flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                    aria-label="Copy phone number"
                    title="Copy phone number"
                  >
                    {copiedPhone ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* WhatsApp */}
              <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div>
                  <span className="flex items-center gap-2 text-xs font-medium text-slate-400">
                    <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                    WhatsApp
                  </span>
                  <p className="mt-2 font-display text-base font-bold text-white tabular-nums">
                    {STORE_CONTACT.whatsappDisplay}
                  </p>
                </div>

                <a
                  href={STORE_CONTACT.whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-btn glass-btn-night inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold tracking-[0.04em] whitespace-nowrap"
                >
                  <span>Message</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>

              {/* Facebook */}
              <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div>
                  <span className="flex items-center gap-2 text-xs font-medium text-slate-400">
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#f472b6]" />
                    Facebook
                  </span>
                  <p className="mt-2 truncate font-display text-sm font-bold text-white">
                    KenoStores Page
                  </p>
                </div>

                <a
                  href={STORE_CONTACT.facebookHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-btn glass-btn-rose inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold tracking-[0.04em] whitespace-nowrap"
                >
                  <span>Visit Page</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {/* Quiet secondary channels from Terms & Conditions */}
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
              <a
                href={STORE_CONTACT.emailHref}
                className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
              >
                <Mail className="h-3.5 w-3.5 text-slate-500" />
                <span>{STORE_CONTACT.email}</span>
              </a>
              <span aria-hidden="true" className="text-slate-700">·</span>
              <a
                href={STORE_CONTACT.instagramHref}
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-white"
              >
                Instagram ({STORE_CONTACT.instagramLabel})
              </a>
              <span aria-hidden="true" className="text-slate-700">·</span>
              <a
                href={STORE_CONTACT.tiktokHref}
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-white"
              >
                TikTok ({STORE_CONTACT.tiktokLabel})
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Line */}
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-slate-500">
          <p>© 2026 KenoStores. All rights reserved.</p>
          <button
            type="button"
            onClick={onOpenTerms}
            className="font-medium text-slate-400 transition-colors hover:text-white"
          >
            Read Terms &amp; Conditions
          </button>
        </div>
      </div>
    </footer>
  );
}

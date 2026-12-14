'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Menu, Moon, Sparkles, Sun, X } from 'lucide-react';
import { APP_LOGO_PATH } from '@/config/defaults';
import { legalService } from '@/services/legalService';
import { useThemeAppearance } from '@/lib/theme';
import { useAuroraConfig } from '@/components/ui/AuroraBackdrop';
import PwaInstallButton from '@/components/pwa/PwaInstallButton';
import CookieConsentBanner from '@/components/legal/CookieConsentBanner';

interface PublicObsidianShellProps {
  children: React.ReactNode;
  activeNav?: 'home' | 'scuole' | 'genitori' | 'trust';
  onStartAuth?: (mode: 'login' | 'register') => void;
}

export default function PublicObsidianShell({
  children,
  activeNav = 'home',
  onStartAuth,
}: PublicObsidianShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isDaylight, toggleTheme } = useThemeAppearance();
  const { config: auroraConfig, toggleScope: toggleAuroraScope } = useAuroraConfig();
  const isFullSiteAurora = auroraConfig.enabled && auroraConfig.scope === 'full-site';

  const navLinks = [
    { label: 'Lettura Chiara', href: '/#lettura-chiara', key: 'home' },
    { label: 'Tutor', href: '/#quantaly-tutor', key: 'tutor' },
    { label: 'Per le Scuole', href: '/scuole', key: 'scuole' },
    { label: 'Per le Famiglie', href: '/genitori', key: 'genitori' },
    { label: 'Privacy', href: '/trust', key: 'trust' },
  ];

  return (
    <div className="q-shell-canvas min-h-screen bg-[#000000] text-[#F5F5F7] flex flex-col">
      {/* 3-Zone Sticky Obsidian Glass Top Bar */}
      <header className="q-header-surface sticky top-0 z-40 border-b border-white/[0.08] bg-black/75 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          {/* Left: Brand Wordmark */}
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[#F5F5F7] hover:opacity-90 transition-opacity shrink-0"
          >
            <img
              src={APP_LOGO_PATH}
              alt="Quantaly"
              className="w-8 h-8 rounded-lg object-cover border border-white/[0.1]"
            />
            <span className="font-display text-lg font-bold tracking-tight">Quantaly</span>
          </Link>

          {/* Center: Clean Editorial Navigation */}
          <nav
            aria-label="Navigazione principale"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navLinks.map((item) => {
              const isCurrent = item.key === activeNav;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`transition-colors ${
                    isCurrent ? 'text-[#F5F5F7]' : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right: Aurora & Theme Switchers + Auth Actions */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleAuroraScope}
              title={
                isFullSiteAurora
                  ? 'Aurora attiva su tutto lo sfondo (clicca per solo card)'
                  : 'Estendi Aurora Boreale su tutto lo sfondo del sito'
              }
              aria-label={
                isFullSiteAurora
                  ? 'Limita Aurora Boreale alle sole card'
                  : 'Estendi Aurora Boreale su tutto lo sfondo'
              }
              className={`min-h-[40px] min-w-[40px] rounded-full border flex items-center justify-center transition-colors ${
                isFullSiteAurora
                  ? 'bg-[#FF6B2B]/15 border-[#FF6B2B]/50 text-[#FF6B2B]'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.1] text-[#8E8E93] hover:text-[#F5F5F7]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              title={
                isDaylight
                  ? 'Passa a Obsidian Dark (tema scuro)'
                  : 'Passa a Daylight / Carta (tema chiaro)'
              }
              aria-label={
                isDaylight
                  ? 'Passa a tema scuro Obsidian Dark'
                  : 'Passa a tema chiaro Daylight Carta'
              }
              className="min-h-[40px] min-w-[40px] rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] flex items-center justify-center transition-colors"
            >
              {isDaylight ? (
                <Moon className="w-4 h-4 text-[#FF6B2B]" />
              ) : (
                <Sun className="w-4 h-4 text-amber-400" />
              )}
            </button>
            {onStartAuth ? (
              <>
                <button
                  type="button"
                  onClick={() => onStartAuth('login')}
                  className="min-h-[40px] px-4 py-2 text-sm font-medium text-[#CBD5E1] hover:text-white transition-colors whitespace-nowrap"
                >
                  Accedi
                </button>
                <button
                  type="button"
                  onClick={() => onStartAuth('register')}
                  className="min-h-[40px] px-5 py-2 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Inizia gratis
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/?auth=login"
                  className="min-h-[40px] px-4 py-2 text-sm font-medium text-[#CBD5E1] hover:text-white transition-colors flex items-center whitespace-nowrap"
                >
                  Accedi
                </Link>
                <Link
                  href="/?auth=register"
                  className="min-h-[40px] px-5 py-2 rounded-full bg-white hover:bg-[#E5E7EB] text-[#050506] text-sm font-semibold transition-colors flex items-center whitespace-nowrap"
                >
                  Inizia gratis
                </Link>
              </>
            )}
          </div>

          {/* Mobile Controls: Aurora + Theme Switcher + Menu Toggle */}
          <div className="md:hidden flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleAuroraScope}
              aria-label={
                isFullSiteAurora
                  ? 'Limita Aurora Boreale alle sole card'
                  : 'Estendi Aurora Boreale su tutto lo sfondo'
              }
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
                isFullSiteAurora
                  ? 'bg-[#FF6B2B]/15 border-[#FF6B2B]/50 text-[#FF6B2B]'
                  : 'bg-white/[0.06] border-white/[0.1] text-[#8E8E93]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                isDaylight
                  ? 'Passa a tema scuro Obsidian Dark'
                  : 'Passa a tema chiaro Daylight Carta'
              }
              className="w-10 h-10 rounded-full bg-white/[0.06] border border-white/[0.1] flex items-center justify-center text-[#F5F5F7]"
            >
              {isDaylight ? (
                <Moon className="w-4 h-4 text-[#FF6B2B]" />
              ) : (
                <Sun className="w-4 h-4 text-amber-400" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Chiudi menu' : 'Apri menu'}
              className="w-10 h-10 rounded-full bg-white/[0.06] flex items-center justify-center text-[#F5F5F7]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/[0.08] bg-[#090A0C] px-5 py-5 space-y-4">
            <nav className="flex flex-col space-y-2.5 text-sm font-medium">
              {navLinks.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1.5 text-[#CBD5E1] hover:text-white transition-colors"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="pt-3 border-t border-white/[0.08] grid grid-cols-2 gap-2.5">
              {onStartAuth ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onStartAuth('login');
                    }}
                    className="min-h-[44px] rounded-full bg-[#141518] border border-white/[0.1] text-sm font-medium text-white"
                  >
                    Accedi
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onStartAuth('register');
                    }}
                    className="min-h-[44px] rounded-full bg-white text-[#050506] text-sm font-semibold"
                  >
                    Inizia gratis
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/?auth=login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="min-h-[44px] rounded-full bg-[#141518] border border-white/[0.1] text-sm font-medium text-white flex items-center justify-center"
                  >
                    Accedi
                  </Link>
                  <Link
                    href="/?auth=register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="min-h-[44px] rounded-full bg-white text-[#050506] text-sm font-semibold flex items-center justify-center"
                  >
                    Inizia gratis
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Mandatory Compliant Legal Footer */}
      <footer className="border-t border-white/[0.08] bg-[#050506] mt-20">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-12 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="space-y-3 md:col-span-2">
              <div className="flex items-center gap-2.5">
                <img
                  src={APP_LOGO_PATH}
                  alt="Quantaly"
                  className="w-7 h-7 rounded-lg object-cover border border-white/[0.1]"
                />
                <span className="font-display text-base font-bold text-[#F5F5F7]">Quantaly</span>
              </div>
              <p className="text-xs text-[#8E8E93] max-w-md leading-relaxed">
                L’ambiente di studio italiano progettato per la massima chiarezza cognitiva, la
                tutela dei minori e l’inclusione scolastica. Zero pubblicità, zero tracciamento.
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <p className="font-semibold text-[#F5F5F7]">Ecosistema</p>
              <ul className="space-y-2 text-[#8E8E93]">
                <li>
                  <Link href="/scuole" className="hover:text-[#F5F5F7] transition-colors">
                    Per le Scuole (0 €)
                  </Link>
                </li>
                <li>
                  <Link href="/genitori" className="hover:text-[#F5F5F7] transition-colors">
                    Per le Famiglie · Quantaly Plus
                  </Link>
                </li>
                <li>
                  <Link href="/docs" className="hover:text-[#F5F5F7] transition-colors">
                    Hub Documentazione
                  </Link>
                </li>
                <li>
                  <PwaInstallButton variant="footer-link" />
                </li>
              </ul>
            </div>

            <div className="space-y-2.5 text-xs">
              <p className="font-semibold text-[#F5F5F7]">Privacy &amp; Compliance</p>
              <ul className="space-y-2 text-[#8E8E93]">
                <li>
                  <Link href="/trust" className="hover:text-[#F5F5F7] transition-colors">
                    Trust Center &amp; Sicurezza
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="hover:text-[#F5F5F7] transition-colors">
                    Informativa Privacy &amp; Cookie
                  </Link>
                </li>
                <li>
                  <Link
                    href="/privacy#accessibilita"
                    className="hover:text-[#F5F5F7] transition-colors"
                  >
                    Dichiarazione di Accessibilità
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => legalService.openCookieConsentBanner()}
                    className="text-left text-[#CBD5E1] hover:text-white underline underline-offset-2 transition-colors"
                  >
                    Rivedi le tue scelte sui cookie
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-[#6B6E77]">
            <span>
              © {new Date().getFullYear()} Quantaly · Piattaforma EdTech v3.1 · GDPR &amp; L. 4/2004
            </span>
            <span>Prezzi Quantaly Plus espressi sempre IVA inclusa · Disdetta in 1 clic</span>
          </div>
        </div>
      </footer>

      <CookieConsentBanner />
    </div>
  );
}

'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Menu, X, ChevronRight, ArrowRight, Search } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import SearchBar from './SearchBar';
import { PAGES_WITH_A_LIGHT_TOP } from '@/lib/page-top';

const BRAND_COLOR_PRIMARY = "bg-red-600";
const BRAND_HOVER_PRIMARY = "hover:bg-red-700";

export default function Header() {
  const pathname = usePathname();
  // The bar floats over the page and is white because almost every page opens on a dark
  // hero. On the pages that open on a white sheet, white on white left the whole menu
  // invisible until the visitor scrolled (24 Dec 2026), so there the bar carries its own
  // light surface and dark type from the first pixel.
  const onLightTop = PAGES_WITH_A_LIGHT_TOP.has(pathname);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (isMobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isMobileMenuOpen]);

  // Keyboard shortcuts for search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // CMD+K or CTRL+K to open search
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      }
      // ESC closes whichever of the two is open
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setIsMobileMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const navLinks = [
    { href: '/features', label: 'Features' },
    { href: '/solutions', label: 'Solutions' },
    { href: '/showcase', label: 'Showcase' },
    { href: '/pricing', label: 'Pricing' },
    { href: '/about', label: 'About' },
    { href: '/contact', label: 'Contact' },
  ];

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
          onLightTop
            ? 'bg-white/95 backdrop-blur-xl border-b border-slate-200 shadow-sm'
            : isScrolled
              ? 'bg-gradient-to-b from-black/50 via-black/30 to-transparent backdrop-blur-2xl shadow-2xl shadow-black/20 border-b border-white/10'
              : 'bg-transparent'
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 lg:h-20">
            {/* Logo */}
            <Link href="/" className="group relative flex items-center transition-opacity hover:opacity-80">
              <Image
                src="/logo.png"
                alt="Foxes Technology"
                width={240}
                height={65}
                className="h-14 w-auto transition-transform group-hover:scale-105 lg:h-16"
                priority
              />
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden lg:flex items-center gap-1">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`group relative px-4 py-2 text-sm font-bold tracking-tight transition-all rounded-lg ${
                    onLightTop
                      ? 'text-slate-800 hover:bg-slate-100 hover:text-red-600'
                      : 'text-white hover:bg-white/10 drop-shadow-lg'
                  }`}
                  style={onLightTop ? undefined : { textShadow: '0 1px 5px rgba(0, 0, 0, 0.5)' }}
                >
                  {link.label}
                  <span className={`absolute bottom-0 left-1/2 h-0.5 w-0 -translate-x-1/2 ${BRAND_COLOR_PRIMARY} transition-all duration-300 group-hover:w-1/2`}></span>
                </Link>
              ))}
            </nav>

            {/* Desktop CTA Buttons */}
            <div className="hidden lg:flex items-center gap-3">
              <button
                onClick={() => setIsSearchOpen(!isSearchOpen)}
                className={`p-2 text-sm font-bold tracking-tight transition-all rounded-lg ${
                  onLightTop
                    ? 'text-slate-800 hover:bg-slate-100 hover:text-red-600'
                    : 'text-white hover:bg-white/10 drop-shadow-lg'
                }`}
                style={onLightTop ? undefined : { textShadow: '0 1px 5px rgba(0, 0, 0, 0.5)' }}
                aria-label="Search"
              >
                <Search className="h-5 w-5" />
              </button>
              <Link
                href="/request-access?source=foxestechnology"
                className={`group relative inline-flex items-center gap-2 overflow-hidden rounded-full ${BRAND_COLOR_PRIMARY} px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-red-500/20 transition-all duration-300 ${BRAND_HOVER_PRIMARY} hover:shadow-red-500/40`}
              >
                <span className="relative z-10">Request access</span>
                <ArrowRight className="relative z-10 h-4 w-4 transition-transform group-hover:translate-x-1" />
                <div className="absolute inset-0 -z-0 bg-gradient-to-r from-red-600 to-orange-600 opacity-0 transition-opacity duration-300 group-hover:opacity-100"></div>
              </Link>
            </div>

            {/* Mobile Menu Button */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className={`lg:hidden p-2 rounded-xl transition-all ${
                onLightTop
                  ? 'text-slate-800 hover:bg-slate-100'
                  : 'text-white hover:bg-white/10 drop-shadow-lg'
              }`}
              style={onLightTop ? undefined : { textShadow: '0 1px 5px rgba(0, 0, 0, 0.5)' }}
              aria-label="Toggle menu"
              aria-expanded={isMobileMenuOpen}
            >
              {isMobileMenuOpen ? (
                <X className="h-6 w-6" />
              ) : (
                <Menu className="h-6 w-6" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Search Modal */}
      <AnimatePresence>
        {isSearchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 sm:pt-24"
          >
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-gradient-to-br from-slate-900/95 via-slate-950/95 to-black/95 backdrop-blur-2xl"
              onClick={() => setIsSearchOpen(false)}
            />

            {/* Search Content */}
            <motion.div
              initial={{ opacity: 0, y: -30, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -30, scale: 0.9 }}
              transition={{ type: 'spring', duration: 0.5, bounce: 0.3 }}
              className="relative w-full max-w-4xl max-h-[85vh] flex flex-col"
            >
              <div className="bg-white rounded-3xl shadow-2xl overflow-hidden border border-gray-100 flex flex-col max-h-full">
                {/* Header */}
                <div className="relative bg-gradient-to-r from-gray-50 to-white px-6 py-5 border-b border-gray-100 flex-shrink-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center shadow-lg shadow-red-500/20">
                        <Search className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-gray-900">Quick Search</h3>
                        <p className="text-xs text-gray-500">Find solutions, features, and more</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setIsSearchOpen(false)}
                      className="p-2.5 hover:bg-gray-100 rounded-xl transition-all duration-200 group"
                      aria-label="Close search"
                    >
                      <X className="w-5 h-5 text-gray-400 group-hover:text-gray-600 transition-colors" />
                    </button>
                  </div>
                </div>

                {/* Search Input and Results Area */}
                <div className="px-6 py-6 flex-1 overflow-y-auto">
                  <SearchBar
                    onResultClick={() => setIsSearchOpen(false)}
                    inline={true}
                    className="w-full"
                  />
                </div>

                {/* Footer */}
                <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex-shrink-0">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-4 text-gray-500">
                      <span className="flex items-center gap-1.5">
                        <kbd className="px-2 py-1 bg-white border border-gray-200 rounded text-xs font-mono shadow-sm">ESC</kbd>
                        <span>to close</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <kbd className="px-2 py-1 bg-white border border-gray-200 rounded text-xs font-mono shadow-sm">↵</kbd>
                        <span>to select</span>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-gray-600">
                      <span>Powered by</span>
                      <span className="font-semibold text-blue-600">Algolia</span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-Screen Mobile Menu */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="fixed inset-0 z-40 lg:hidden"
          >
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-950/95 backdrop-blur-xl"
              onClick={() => setIsMobileMenuOpen(false)}
            />

            {/* Menu Content */}
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
              className="relative h-full overflow-y-auto"
            >
              <div className="min-h-full flex flex-col px-6 pt-24 pb-8">
                {/* Navigation Links */}
                <nav className="flex-1 space-y-2">
                  {navLinks.map((link, index) => (
                    <motion.div
                      key={link.href}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.1, duration: 0.3 }}
                    >
                      <Link
                        href={link.href}
                        className="group flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-6 py-4 transition-all hover:border-red-500/50 hover:bg-red-500/10"
                        onClick={() => setIsMobileMenuOpen(false)}
                      >
                        <span className="text-2xl font-black text-white">{link.label}</span>
                        <ChevronRight className="h-6 w-6 text-gray-400 transition-all group-hover:translate-x-1 group-hover:text-red-500" />
                      </Link>
                    </motion.div>
                  ))}
                </nav>

                {/* Bottom CTA Section */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5, duration: 0.3 }}
                  className="space-y-4 pt-8 border-t border-white/10"
                >
                  <Link
                    href="/request-access?source=foxestechnology"
                    className={`group flex items-center justify-center gap-2 rounded-2xl ${BRAND_COLOR_PRIMARY} px-6 py-4 text-lg font-bold text-white shadow-2xl shadow-red-500/30 transition-all ${BRAND_HOVER_PRIMARY}`}
                    onClick={() => setIsMobileMenuOpen(false)}
                  >
                    <span>Request access</span>
                    <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                  </Link>
                </motion.div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
import Link from 'next/link';

export function Footer() {
  return (
    <footer className="border-t border-primary/10 bg-surface-deep">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-medium tracking-wider text-cream/60">Zarify</span>
            <div className="h-3 w-px bg-primary/20" />
            <span className="text-[9px] uppercase tracking-[0.3em] text-primary/40">Atelier</span>
          </div>
          <nav className="flex gap-6 text-[11px] uppercase tracking-widest text-cream/30">
            <Link href="/catalog" className="hover:text-primary transition-colors">Catalog</Link>
            <Link href="/about" className="hover:text-primary transition-colors">About</Link>
            <Link href="/contact" className="hover:text-primary transition-colors">Contact</Link>
          </nav>
          <p className="text-[10px] tracking-wider text-cream/15">&copy; {new Date().getFullYear()} Zarify</p>
        </div>
      </div>
    </footer>
  );
}

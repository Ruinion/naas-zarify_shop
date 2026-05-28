import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function HomePage() {
  return (
    <div className="flex flex-col">
      <section className="relative overflow-hidden bg-surface-deep">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgba(212,175,55,0.08)_0%,transparent_60%)]" />
        <div className="relative mx-auto max-w-7xl px-4 py-24 sm:px-6 sm:py-32 lg:px-8">
          <div className="max-w-2xl">
            <p className="mb-4 text-[10px] font-medium uppercase tracking-[0.22em] text-primary">
              Wholesale Atelier · Est. 2024
            </p>
            <h1 className="font-display text-4xl font-medium tracking-wide text-cream sm:text-5xl lg:text-6xl">
              Where fashion is{' '}
              <span className="italic text-primary">curated</span>
            </h1>
            <div className="mt-4 h-px w-24 bg-gradient-to-r from-primary to-primary/10" />
            <p className="mt-6 text-sm font-light leading-7 text-cream/40">
              Premium wholesale collections from top manufacturers.
              Volume pricing, express delivery, and business tools — all in one atelier.
            </p>
            <div className="mt-10 flex gap-4">
              <Link href="/catalog">
                <Button size="lg">Shop Collection</Button>
              </Link>
              <Link href="/register">
                <Button variant="outline" size="lg">View Catalog</Button>
              </Link>
            </div>
          </div>
        </div>
        <div className="absolute -bottom-10 -right-10 h-20 w-20 border-b border-r border-primary/20" />
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-3">
          {[
            { title: 'Wholesale Pricing', desc: 'Volume discounts and tiered pricing on all collections' },
            { title: 'Express Delivery', desc: 'Multiple shipping options with real-time tracking' },
            { title: 'Business Tools', desc: 'Order history, invoices, and account management' },
          ].map((f) => (
            <div key={f.title} className="rounded-xl border border-primary/10 bg-surface p-8 transition-all hover:border-primary/25">
              <h3 className="font-display text-lg font-medium text-cream">{f.title}</h3>
              <p className="mt-2 text-sm font-light text-cream/35">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

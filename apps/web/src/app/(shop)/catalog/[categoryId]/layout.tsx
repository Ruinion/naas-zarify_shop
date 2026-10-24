import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { fetchCategories } from '@/lib/serverApi';
import { SITE_NAME, pageOpenGraph } from '@/lib/site';

// A category's list of subcategories (the page renders in the browser). A
// layout cannot see ?subcategoryId=, so a subcategory's list of types keeps
// its category's title, and neither sets a canonical URL that would merge them.

type Params = { params: Promise<{ categoryId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { categoryId } = await params;
  const category = (await fetchCategories()).find((c) => c.id === categoryId);
  if (!category) return {};
  const subcategories = (category.subcategories ?? []).map((s) => s.name).slice(0, 6);
  // Top-level names are often adjectives ("Женская", "Детям"), so the
  // wording never puts "оптом" straight after one.
  const title = `${category.name} — оптовый каталог | ${SITE_NAME}`;
  const description =
    `Раздел «${category.name}»: товары оптом для бизнеса` +
    (subcategories.length > 0 ? ` — ${subcategories.join(', ')}` : '') +
    '. Цены за единицу, скидки за объём, заказ партиями.';
  return { title, description, openGraph: pageOpenGraph(title, description, `/catalog/${category.id}`) };
}

export default function CategoryLayout({ children }: { children: ReactNode }) {
  return children;
}

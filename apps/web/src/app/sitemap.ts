import type { MetadataRoute } from 'next';
import { LEGAL_DOCUMENT_SLUGS } from '@zarify/shared-types';
import { listHref } from '@/lib/catalogTree';
import { fetchCategories, fetchListedProducts } from '@/lib/serverApi';
import { absoluteUrl } from '@/lib/site';

// Built on request from cached catalog reads (serverApi.ts). A build-time
// sitemap would be made while the image builds, when the API is out of reach,
// and would list no products until the next deploy.
export const dynamic = 'force-dynamic';

type Entry = MetadataRoute.Sitemap[number];

const page = (path: string, changeFrequency: Entry['changeFrequency'], priority: number): Entry => ({
  url: absoluteUrl(path),
  changeFrequency,
  priority,
});

/** Empty levels would only be thin pages; a tree without counts lists every level. */
const hasProducts = (level: { productCount?: number }) => (level.productCount ?? 1) > 0;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, products] = await Promise.all([fetchCategories(), fetchListedProducts()]);

  const entries: Entry[] = [page('/', 'daily', 1), page('/catalog', 'daily', 0.9)];

  for (const category of categories) {
    if (!hasProducts(category)) continue;
    entries.push(page(`/catalog/${category.id}`, 'weekly', 0.8));
    entries.push(page(listHref({ categoryId: category.id }), 'daily', 0.8));
    for (const sub of category.subcategories ?? []) {
      if (!hasProducts(sub)) continue;
      // A subcategory's screen of types (/catalog/<id>?subcategoryId=) is left
      // out: it carries its category's title, so it would read as a duplicate.
      // Its product list below is the subcategory's landing page.
      entries.push(page(listHref({ subcategoryId: sub.id }), 'daily', 0.7));
      for (const leaf of sub.subSubcategories ?? []) {
        if (hasProducts(leaf)) entries.push(page(listHref({ subSubcategoryId: leaf.id }), 'daily', 0.6));
      }
    }
  }

  for (const product of products) {
    entries.push(page(`/product/${product.id}`, 'weekly', 0.6));
  }

  entries.push(page('/legal', 'yearly', 0.1));
  for (const slug of LEGAL_DOCUMENT_SLUGS) entries.push(page(`/${slug}`, 'yearly', 0.1));

  return entries;
}

import { cache, type ReactNode } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductViewTracker } from '@/components/analytics/ProductViewTracker';
import { JsonLd } from '@/components/seo/JsonLd';
import { fetchCatalogRubRate, fetchProduct } from '@/lib/serverApi';
import { OG_IMAGE, SITE_NAME } from '@/lib/site';
import {
  productBreadcrumbJsonLd,
  productCategoryPath,
  productImages,
  productJsonLd,
} from '@/lib/structuredData';

// The product page itself renders in the browser (it differs per shell and
// per buyer). This server layout gives it what crawlers and link previews
// read before any script runs: title, description, image, canonical URL and
// schema.org markup, all from the Russian catalog.

type Params = { params: Promise<{ id: string }> };

/** One API read per request, shared by the metadata and the layout. */
const loadProduct = cache((id: string) => fetchProduct(id));

/** Description snippet length search engines show in full. */
const DESCRIPTION_MAX = 160;

function snippet(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= DESCRIPTION_MAX ? flat : `${flat.slice(0, DESCRIPTION_MAX - 1).trimEnd()}…`;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const res = await loadProduct(id);
  // An outage keeps the site-wide title; a missing product gets the 404 page's.
  if (res.status !== 'ok') return {};

  const product = res.data;
  const title = `${product.name} — купить оптом | ${SITE_NAME}`;
  const category = productCategoryPath(product);
  const description = snippet(
    [
      product.description,
      `Оптом от ${product.minOrderQty} шт.`,
      category ? `Категория: ${category.replace(/ > /g, ', ')}.` : null,
      `Артикул ${product.sku}.`,
    ]
      .filter(Boolean)
      .join(' '),
  );
  const path = `/product/${product.id}`;
  const image = productImages(product)[0];

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      url: path,
      title,
      description,
      siteName: SITE_NAME,
      locale: 'ru_RU',
      images: [image ? { url: image, alt: product.name } : OG_IMAGE],
    },
    // Hidden or archived products stay reachable by link but out of search.
    ...(product.isActive ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function ProductLayout({ children, params }: Params & { children: ReactNode }) {
  const { id } = await params;
  const res = await loadProduct(id);
  // A deleted product answers 404, not an empty 200 page search engines keep indexing.
  if (res.status === 'not-found') notFound();
  if (res.status !== 'ok') return children;

  const product = res.data;
  const rubPerCny = await fetchCatalogRubRate();
  return (
    <>
      <JsonLd data={[productJsonLd(product, rubPerCny), productBreadcrumbJsonLd(product)]} />
      <ProductViewTracker
        product={{
          id: product.id,
          sku: product.sku,
          name: product.name,
          basePrice: product.basePrice,
          categoryName: product.categoryName,
          subcategoryName: product.subcategoryName,
          subSubcategoryName: product.subSubcategoryName,
        }}
        rubPerCny={rubPerCny}
      />
      {children}
    </>
  );
}

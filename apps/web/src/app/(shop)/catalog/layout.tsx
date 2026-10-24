import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { SITE_NAME, pageOpenGraph } from '@/lib/site';

// Title of the catalog root; the category and product-list routes below
// replace it with their own.
const TITLE = `Каталог оптовых товаров: одежда, обувь, аксессуары | ${SITE_NAME}`;
const DESCRIPTION =
  'Каталог Naas-Zarify для оптовых покупателей: женская, мужская и детская одежда, обувь и аксессуары. ' +
  'Цены за единицу, скидки за объём, заказ партиями.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: pageOpenGraph(TITLE, DESCRIPTION, '/catalog'),
};

export default function CatalogLayout({ children }: { children: ReactNode }) {
  return children;
}

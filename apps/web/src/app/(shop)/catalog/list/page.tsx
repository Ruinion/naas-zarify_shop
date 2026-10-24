import type { Metadata } from 'next';
import { CatalogList } from '@/components/catalog/CatalogListScreen';
import { findCatalogLevelName, listHref, type CatalogLevel } from '@/lib/catalogTree';
import { fetchCategories } from '@/lib/serverApi';
import { SITE_NAME, pageOpenGraph } from '@/lib/site';

// The product grid of one catalog level is the page a search for "<category>
// оптом" should land on, so it gets its own title and canonical URL. The grid
// itself renders in the browser (CatalogListScreen).

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const param = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) || undefined;

/** Only the deepest level filters the grid, so it alone names the page. */
function deepestLevel(level: CatalogLevel): CatalogLevel | null {
  if (level.subSubcategoryId) return { subSubcategoryId: level.subSubcategoryId };
  if (level.subcategoryId) return { subcategoryId: level.subcategoryId };
  if (level.categoryId) return { categoryId: level.categoryId };
  return null;
}

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const query = await searchParams;
  if (param(query.search)) {
    // Results pages are closed in robots.txt too; this covers links to them.
    return { title: `Поиск по каталогу — ${SITE_NAME}`, robots: { index: false, follow: true } };
  }
  const level = deepestLevel({
    categoryId: param(query.categoryId),
    subcategoryId: param(query.subcategoryId),
    subSubcategoryId: param(query.subSubcategoryId),
  });
  if (!level) {
    const title = `Все товары оптом — каталог | ${SITE_NAME}`;
    return {
      title,
      alternates: { canonical: '/catalog/list' },
      openGraph: pageOpenGraph(title, undefined, '/catalog/list'),
    };
  }
  const name = findCatalogLevelName(await fetchCategories(), level)?.name;
  // Unknown level or no API: the site-wide title, and no canonical to get wrong.
  if (!name) return {};
  // Level names can be adjectives ("Женская", "Детям"): "оптом" never follows one directly.
  const title = `${name} — купить оптом | ${SITE_NAME}`;
  const description =
    `Раздел «${name}»: товары оптом для бизнеса. Цены за единицу со скидками за объём, ` +
    'заказ партиями от минимального лота, доставка по России и Беларуси.';
  const path = listHref(level);
  return { title, description, alternates: { canonical: path }, openGraph: pageOpenGraph(title, description, path) };
}

export default function CatalogListPage() {
  return <CatalogList />;
}

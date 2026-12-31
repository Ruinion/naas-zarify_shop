import {
  bannerLinkHref,
  parseBannerLink,
  type BannerLink,
  type ContentLang,
} from '@zarify/shared-types';

/** A banner as GET /banners/all returns it. */
export interface AdminBanner {
  id: string;
  title: string | null;
  imageUrl: string;
  mobileImageUrl: string | null;
  linkUrl: string | null;
  languages: ContentLang[];
  startsAt: string | null;
  endsAt: string | null;
  sortOrder: number;
  isActive: boolean;
}

export type LinkKind = 'none' | BannerLink['kind'];

/** The modal's form; the link is split into one field per kind. */
export interface BannerFormValues {
  title?: string;
  linkKind: LinkKind;
  productId?: string;
  /** A category tree node: `c:<id>`, `s:<id>` or `ss:<id>`. */
  categoryNode?: string;
  searchQuery?: string;
  url?: string;
  languages: ContentLang[];
  /** `datetime-local` values, in the manager's time zone. */
  startsAt?: string;
  endsAt?: string;
  sortOrder: number;
  isActive: boolean;
}

/** Each language in its own name, the same in every admin language. */
export const LANGUAGE_NAMES: Record<ContentLang, string> = {
  ru: 'Русский',
  en: 'English',
  tr: 'Türkçe',
  fa: 'فارسی',
  es: 'Español',
};

// ─── Category tree ───

export interface CategoryTree {
  id: string;
  name: string;
  subcategories?: { id: string; name: string; subSubcategories?: { id: string; name: string }[] }[];
}

type CategoryLevel = Omit<Extract<BannerLink, { kind: 'category' }>, 'kind'>;

export interface CategoryNode {
  level: CategoryLevel;
  /** Names from the top, for the table. */
  path: string[];
}

/** Every pickable node by its key, with the full chain of ids the link carries. */
export function categoryNodes(tree: CategoryTree[]): Map<string, CategoryNode> {
  const nodes = new Map<string, CategoryNode>();
  for (const cat of tree) {
    nodes.set(`c:${cat.id}`, { level: { categoryId: cat.id }, path: [cat.name] });
    for (const sub of cat.subcategories ?? []) {
      nodes.set(`s:${sub.id}`, {
        level: { categoryId: cat.id, subcategoryId: sub.id },
        path: [cat.name, sub.name],
      });
      for (const ss of sub.subSubcategories ?? []) {
        nodes.set(`ss:${ss.id}`, {
          level: { categoryId: cat.id, subcategoryId: sub.id, subSubcategoryId: ss.id },
          path: [cat.name, sub.name, ss.name],
        });
      }
    }
  }
  return nodes;
}

/** The node a saved link points at: its deepest level. */
export function nodeKeyOf(level: CategoryLevel): string | undefined {
  if (level.subSubcategoryId) return `ss:${level.subSubcategoryId}`;
  if (level.subcategoryId) return `s:${level.subcategoryId}`;
  if (level.categoryId) return `c:${level.categoryId}`;
  return undefined;
}

// ─── Form ↔ banner ───

export function toFormValues(banner: AdminBanner | null): BannerFormValues {
  const values: BannerFormValues = {
    title: banner?.title ?? '',
    linkKind: 'none',
    languages: banner?.languages ?? [],
    startsAt: toLocalInput(banner?.startsAt ?? null),
    endsAt: toLocalInput(banner?.endsAt ?? null),
    sortOrder: banner?.sortOrder ?? 0,
    isActive: banner?.isActive ?? true,
  };
  const link = banner?.linkUrl ? parseBannerLink(banner.linkUrl) : null;
  if (!link) return values;
  values.linkKind = link.kind;
  if (link.kind === 'product') values.productId = link.productId;
  if (link.kind === 'category') values.categoryNode = nodeKeyOf(link);
  if (link.kind === 'search') values.searchQuery = link.query;
  if (link.kind === 'url') values.url = link.url;
  return values;
}

/** The stored link for the form's choice; '' for none (which clears it). */
export function linkFromValues(values: BannerFormValues, nodes: Map<string, CategoryNode>): string {
  switch (values.linkKind) {
    case 'product':
      return values.productId ? bannerLinkHref({ kind: 'product', productId: values.productId }) : '';
    case 'category': {
      const node = values.categoryNode ? nodes.get(values.categoryNode) : undefined;
      return node ? bannerLinkHref({ kind: 'category', ...node.level }) : '';
    }
    case 'search':
      return values.searchQuery?.trim() ? bannerLinkHref({ kind: 'search', query: values.searchQuery }) : '';
    case 'url':
      return values.url?.trim() ?? '';
    default:
      return '';
  }
}

// ─── Dates ───

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO → `YYYY-MM-DDTHH:mm` in local time, as `<input type="datetime-local">` wants it. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The input's local time → ISO; '' stays '' (which clears the date). */
export function fromLocalInput(value?: string): string {
  return value ? new Date(value).toISOString() : '';
}

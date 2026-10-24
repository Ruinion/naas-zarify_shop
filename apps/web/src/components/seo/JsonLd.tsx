import { serializeJsonLd } from '@/lib/structuredData';

/** schema.org markup for crawlers, rendered on the server into the page body. */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}

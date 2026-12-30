import {
  LEGAL_DOCUMENTS,
  LEGAL_DOCUMENT_SLUGS,
  LEGAL_OPERATOR,
  LEGAL_SITE_URL,
  isLegalDocumentSlug,
  legalSlugForHref,
  splitLegalLinks,
  type LegalBlock,
} from '@zarify/shared-types';

// The legal texts live in packages/shared-types so the website and the app
// show the same Russian text; that package has no test runner, so the link
// splitter and the documents' own invariants are tested here.

function blockTexts(block: LegalBlock): string[] {
  switch (block.type) {
    case 'p':
    case 'subheading':
      return [block.text];
    case 'list':
      return block.items;
    case 'fields':
      return block.rows.flatMap((row) => [row.label, row.text]);
  }
}

function documentTexts(slug: keyof typeof LEGAL_DOCUMENTS): string[] {
  const doc = LEGAL_DOCUMENTS[slug];
  return [doc.title, doc.edition, ...doc.sections.flatMap((s) => [s.heading, ...s.blocks.flatMap(blockTexts)])];
}

describe('splitLegalLinks', () => {
  it('returns plain text untouched', () => {
    expect(splitLegalLinks('Без ссылок.')).toEqual([{ text: 'Без ссылок.' }]);
  });

  it('links a URL and leaves the closing full stop outside it', () => {
    expect(splitLegalLinks('Политика: https://naas-zarify.shop/privacy.')).toEqual([
      { text: 'Политика: ' },
      { text: 'https://naas-zarify.shop/privacy', href: 'https://naas-zarify.shop/privacy' },
      { text: '.' },
    ]);
  });

  it('links a URL inside brackets without the bracket', () => {
    expect(splitLegalLinks('(https://naas-zarify.shop/consent);')).toEqual([
      { text: '(' },
      { text: 'https://naas-zarify.shop/consent', href: 'https://naas-zarify.shop/consent' },
      { text: ');' },
    ]);
  });

  it('turns an e-mail address into a mailto link', () => {
    expect(splitLegalLinks('пишите на zashrafi@bk.ru. Ответ')).toEqual([
      { text: 'пишите на ' },
      { text: 'zashrafi@bk.ru', href: 'mailto:zashrafi@bk.ru' },
      { text: '. Ответ' },
    ]);
  });

  it('leaves bare host names as text', () => {
    expect(splitLegalLinks('сервис flagcdn.com и portal.nalog.gov.by')).toEqual([
      { text: 'сервис flagcdn.com и portal.nalog.gov.by' },
    ]);
  });
});

describe('legalSlugForHref', () => {
  it('recognises our own document pages', () => {
    expect(legalSlugForHref(`${LEGAL_SITE_URL}/offer`)).toBe('offer');
    expect(legalSlugForHref(`${LEGAL_SITE_URL}/privacy`)).toBe('privacy');
  });

  it('ignores other pages and other sites', () => {
    expect(legalSlugForHref(`${LEGAL_SITE_URL}/account/delete`)).toBeNull();
    expect(legalSlugForHref('https://example.com/privacy')).toBeNull();
    expect(legalSlugForHref(`mailto:${LEGAL_OPERATOR.email}`)).toBeNull();
  });
});

describe('legal documents', () => {
  it('has every document under its own slug and path', () => {
    for (const slug of LEGAL_DOCUMENT_SLUGS) {
      expect(isLegalDocumentSlug(slug)).toBe(true);
      expect(LEGAL_DOCUMENTS[slug].slug).toBe(slug);
      expect(LEGAL_DOCUMENTS[slug].path).toBe(`/${slug}`);
    }
    expect(isLegalDocumentSlug('cookies')).toBe(false);
  });

  it('names the operator and its contact in every document', () => {
    for (const slug of LEGAL_DOCUMENT_SLUGS) {
      const text = documentTexts(slug).join('\n');
      expect(text).toContain(LEGAL_OPERATOR.inn);
      expect(text).toContain(LEGAL_OPERATOR.address);
      expect(text).toContain(LEGAL_OPERATOR.email);
    }
  });

  it('links only to pages that exist on the site', () => {
    // '' is the site itself, quoted in every document's requisites; /settings
    // is where the privacy policy sends visitors to change their cookie choice.
    const known = new Set(['', ...LEGAL_DOCUMENT_SLUGS.map((s) => `/${s}`), '/account/delete', '/settings']);
    for (const slug of LEGAL_DOCUMENT_SLUGS) {
      for (const segment of documentTexts(slug).flatMap(splitLegalLinks)) {
        if (!segment.href?.startsWith(LEGAL_SITE_URL)) continue;
        expect(known).toContain(segment.href.slice(LEGAL_SITE_URL.length));
      }
    }
  });

  it('gives a term for every processing purpose of the privacy policy', () => {
    const purposes = LEGAL_DOCUMENTS.privacy.sections
      .flatMap((s) => s.blocks)
      .filter((b): b is Extract<LegalBlock, { type: 'fields' }> => b.type === 'fields');
    expect(purposes.length).toBeGreaterThanOrEqual(6);
    for (const purpose of purposes) {
      const labels = purpose.rows.map((r) => r.label);
      expect(labels).toEqual(expect.arrayContaining(['Данные', 'Основания', 'Срок']));
    }
  });

  // What sign-up collects and how to take it back: the stores compare the
  // policy with the app (App Store 5.1.1, Google Play data safety).
  it('tells applicants about shop photos and cancelling, in the policy and the consent', () => {
    for (const slug of ['privacy', 'consent'] as const) {
      const text = documentTexts(slug).join('\n').toLowerCase();
      expect(text).toContain('фотографии магазина');
      expect(text).toContain('фотография профиля');
      expect(text).toMatch(/отмен(ить|ив) регистрацию/);
    }
    expect(documentTexts('terms').join('\n')).toContain('отменить регистрацию');
  });

  // One text serves every store, and Apple rejects apps that name another (2.3.10).
  it('names no app store', () => {
    for (const slug of LEGAL_DOCUMENT_SLUGS) {
      expect(documentTexts(slug).join('\n')).not.toMatch(/rustore|google play|app store/i);
    }
  });
});

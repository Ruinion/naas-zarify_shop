import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CONTENT_LANGS } from '@zarify/shared-types';
import { FilterOptionsQueryDto, QueryProductsDto } from './product.dto';

/**
 * The global pipe runs with `forbidNonWhitelisted`, so a query parameter that
 * no DTO declares is a 400 rather than an ignored extra. `?lang=` is part of
 * the documented contract and is read off the raw request by @Lang(), which
 * means nothing else would catch it being rejected here.
 */
describe('catalog query DTOs — the ?lang= override', () => {
  const check = <T extends object>(cls: new () => T, query: Record<string, unknown>) =>
    validateSync(plainToInstance(cls, query), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

  test('the product list accepts every content language', () => {
    expect(CONTENT_LANGS).toContain('es');
    for (const lang of CONTENT_LANGS) {
      expect(check(QueryProductsDto, { lang })).toHaveLength(0);
    }
  });

  test('the filter options endpoint accepts it too', () => {
    expect(check(FilterOptionsQueryDto, { lang: 'fa' })).toHaveLength(0);
  });

  test('it stays optional', () => {
    expect(check(QueryProductsDto, { search: 'бумага' })).toHaveLength(0);
  });

  test('an unknown language is rejected rather than silently ignored', () => {
    expect(check(QueryProductsDto, { lang: 'klingon' }).length).toBeGreaterThan(0);
  });

  test('an undeclared parameter is still rejected', () => {
    // Proves the guard above is real: this DTO does reject stray keys, so the
    // `lang` cases passing is not an artefact of a loose configuration.
    expect(check(QueryProductsDto, { langauge: 'fa' }).length).toBeGreaterThan(0);
  });
});

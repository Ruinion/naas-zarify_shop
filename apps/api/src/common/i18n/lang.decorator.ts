import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  createParamDecorator,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import type { Request, Response } from 'express';
import { parseLang, type ContentLang } from './lang';

/**
 * Resolved content language for the request: `@Lang() lang: ContentLang`.
 *
 * Read from `Accept-Language` with `?lang=` as an override, never from the JWT.
 * Every catalog endpoint is `@Public()` and anonymous browsing is the bulk of
 * the traffic, so `User.language` would be absent exactly when it matters.
 */
export const Lang = createParamDecorator((_data: unknown, ctx: ExecutionContext): ContentLang => {
  const request = ctx.switchToHttp().getRequest<Request>();
  const query = request.query?.lang;

  return parseLang(request.headers['accept-language'], typeof query === 'string' ? query : undefined);
});

/** Swagger description of the header, shared by every catalog controller. */
export const ACCEPT_LANGUAGE = {
  name: 'Accept-Language',
  required: false,
  description:
    'Language for catalog text: ru (the source, and the default), en, tr, fa or es. ' +
    'Untranslated text falls back to Russian. `?lang=` overrides this header.',
} as const;

/**
 * Sets `Vary: Accept-Language` on responses whose body depends on the language.
 *
 * Nothing caches these responses today, which is exactly why this is easy to
 * forget: the first CDN, reverse proxy or service worker put in front of the
 * API would otherwise hand one shopper's language to everyone behind it.
 */
@Injectable()
export class VaryLanguageInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    // res.vary() appends; setHeader would clobber the `Vary: Origin` that CORS
    // puts there.
    ctx.switchToHttp().getResponse<Response>().vary('Accept-Language');

    return next.handle();
  }
}

'use client';

import { useI18n } from '@/lib/i18n';
import { StackHeader } from '@/components/shell/StackHeader';
import { PRIVACY_POLICY, type PolicyText } from './policy';

/**
 * Privacy policy, linked from the storefront footer and from the mobile
 * app's Profile tab; the RuStore and Play listings point here. Russian is
 * the governing text (152-ФЗ); English for the other UI languages.
 */
export default function PrivacyPage() {
  const { t, locale } = useI18n();
  const policy: PolicyText = locale === 'ru' ? PRIVACY_POLICY.ru : PRIVACY_POLICY.en;

  return (
    <div className="flex flex-1 flex-col pb-10 md:mx-auto md:w-full md:max-w-3xl md:px-6 md:py-8">
      <StackHeader title={t('footer.privacy')} backHref="/profile" />
      <article className="px-4 pt-2 md:px-0" lang={locale === 'ru' ? 'ru' : 'en'} dir="ltr">
        <h1 className="t-hero hidden text-cream md:block">{policy.title}</h1>
        <p className="t-body mt-2 text-[13px] text-cream-dim">{policy.updated}</p>
        {policy.sections.map((section) => (
          <section key={section.heading} className="mt-7">
            <h2 className="t-title text-[17px] text-cream">{section.heading}</h2>
            {section.paragraphs.map((paragraph, i) => (
              <p key={i} className="t-body mt-2.5 text-[15px] leading-relaxed text-cream-dim">
                {paragraph}
              </p>
            ))}
            {section.items ? (
              <ul className="mt-2.5 list-disc space-y-1.5 ps-5">
                {section.items.map((item) => (
                  <li key={item} className="t-body text-[15px] leading-relaxed text-cream-dim">
                    {item}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </article>
    </div>
  );
}

import { Fragment } from 'react';
import { Alert, Linking, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import {
  legalSlugForHref,
  splitLegalLinks,
  type LegalBlock,
  type LegalDocument,
} from '@zarify/shared-types';
import { COLORS, FONTS } from '@/lib/config';
import { directional, leading } from '@/lib/rtl';

/** Our own documents open in the app; other pages in the browser sheet, e-mail in the mail app. */
function openLink(href: string, fallbackTitle: string) {
  const slug = legalSlugForHref(href);
  if (slug) {
    router.push({ pathname: '/legal/[doc]', params: { doc: slug } });
    return;
  }
  const opening = href.startsWith('mailto:') ? Linking.openURL(href) : WebBrowser.openBrowserAsync(href);
  opening.catch(() => Alert.alert(fallbackTitle, href.replace(/^mailto:/, '')));
}

/** Paragraph text with its URLs and e-mail addresses tappable. */
function LinkedText({ text, style }: { text: string; style: StyleProp<TextStyle> }) {
  const { t } = useTranslation();
  return (
    <Text style={style}>
      {splitLegalLinks(text).map((segment, i) =>
        segment.href ? (
          <Text
            key={i}
            style={styles.link}
            accessibilityRole="link"
            onPress={() => openLink(segment.href as string, t('common.errorTitle'))}
          >
            {segment.text}
          </Text>
        ) : (
          <Fragment key={i}>{segment.text}</Fragment>
        ),
      )}
    </Text>
  );
}

function Block({ block }: { block: LegalBlock }) {
  switch (block.type) {
    case 'p':
      return <LinkedText text={block.text} style={styles.paragraph} />;
    case 'subheading':
      return <Text style={styles.subheading} accessibilityRole="header">{block.text}</Text>;
    case 'list':
      return (
        <View style={styles.list}>
          {block.items.map((item) => (
            <View key={item} style={styles.listItem}>
              <Text style={styles.bullet}>•</Text>
              <LinkedText text={item} style={styles.listText} />
            </View>
          ))}
        </View>
      );
    case 'fields':
      return (
        <View style={styles.fields}>
          {block.rows.map((row) => (
            <View key={row.label}>
              <Text style={styles.fieldLabel}>{row.label}</Text>
              <LinkedText text={row.text} style={styles.fieldText} />
            </View>
          ))}
        </View>
      );
  }
}

/**
 * One legal document, bundled in the app: readable before signing in and
 * offline, identical to the website's text (packages/shared-types/src/legal).
 * Always Russian — the governing text; a note says so in other languages.
 */
export function LegalDocumentView({ doc }: { doc: LegalDocument }) {
  const { t, i18n } = useTranslation();
  return (
    <View>
      {i18n.language !== 'ru' ? <Text style={styles.note}>{t('legal.russianOnly')}</Text> : null}
      <Text style={styles.title} accessibilityRole="header">{doc.title}</Text>
      <Text style={styles.edition}>{doc.edition}</Text>
      {doc.sections.map((section) => (
        <View key={section.heading} style={styles.section}>
          <Text style={styles.heading} accessibilityRole="header">{section.heading}</Text>
          {section.blocks.map((block, i) => <Block key={i} block={block} />)}
        </View>
      ))}
    </View>
  );
}

const BODY = { fontSize: 15, lineHeight: leading(15, 22), fontFamily: FONTS.serif, color: COLORS.creamDim };

// Russian text inside a possibly right-to-left session stays left to right:
// RTL sessions swap left/right alignment, so 'right' lands on the left there.
const LTR = { writingDirection: 'ltr', textAlign: directional('left', 'right') } as const;

const styles = StyleSheet.create({
  note: {
    ...BODY,
    fontSize: 13,
    lineHeight: leading(13, 18),
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 16,
  },
  title: { ...LTR, fontSize: 24, lineHeight: leading(24, 30), fontFamily: FONTS.serifBold, color: COLORS.cream },
  edition: { ...BODY, ...LTR, fontSize: 13, lineHeight: leading(13, 18), marginTop: 6 },
  section: { marginTop: 24 },
  heading: { ...LTR, fontSize: 17, lineHeight: leading(17, 24), fontFamily: FONTS.serifBold, color: COLORS.cream },
  subheading: {
    ...LTR,
    fontSize: 15,
    lineHeight: leading(15, 21),
    fontFamily: FONTS.serifSemiBold,
    color: COLORS.cream,
    marginTop: 18,
  },
  paragraph: { ...BODY, ...LTR, marginTop: 10 },
  list: { marginTop: 10, gap: 6 },
  // Bullet on the left even in right-to-left sessions (Yoga mirrors 'row').
  listItem: { flexDirection: directional('row', 'row-reverse'), gap: 8 },
  bullet: { ...BODY, color: COLORS.primary },
  listText: { ...BODY, ...LTR, flex: 1 },
  fields: {
    marginTop: 10,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    padding: 12,
  },
  fieldLabel: {
    ...LTR,
    fontSize: 12,
    lineHeight: leading(12, 16),
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
    textTransform: 'uppercase',
  },
  fieldText: { ...BODY, ...LTR },
  link: { color: COLORS.primaryLight, textDecorationLine: 'underline' },
});

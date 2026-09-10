import { useEffect, useRef, useState } from 'react';
import {
  View, TextInput, Text, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { fetchYandexSuggestions, parseYandexAddress, type SuggestResult, type ParsedAddress } from '@/lib/yandexSuggest';

const DEBOUNCE_MS = 300;
const MIN_QUERY_LENGTH = 3;
// Keeps the in-flow dropdown from pushing the whole form off-screen.
const MAX_VISIBLE_SUGGESTIONS = 5;

// Yandex Suggest expects full locale tags, keyed by the app language.
const SUGGEST_LANG: Record<string, string> = {
  ru: 'ru_RU',
  tr: 'tr_TR',
  en: 'en_US',
  // Yandex Suggest has no Persian locale; English results are the deliberate fallback.
  fa: 'en_US',
};

interface Props {
  onSelect: (addr: ParsedAddress) => void;
  lang?: string;
  placeholder?: string;
}

export function AddressAutocomplete({ onSelect, lang, placeholder }: Props) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SuggestResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Monotonic sequence number: only the response matching the latest request
  // may update state, so out-of-order network responses are ignored.
  const requestSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  const suggestLang = lang ?? SUGGEST_LANG[i18n.language] ?? SUGGEST_LANG.en;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      // Invalidate any in-flight request so it can never setState after unmount.
      requestSeqRef.current += 1;
    };
  }, []);

  const handleChange = (text: string) => {
    setQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    // Any earlier in-flight fetch is now stale.
    requestSeqRef.current += 1;
    if (text.length < MIN_QUERY_LENGTH) {
      setResults([]);
      setOpen(false);
      setLoading(false);
      return;
    }
    const seq = requestSeqRef.current;
    debounceRef.current = setTimeout(async () => {
      if (!isMountedRef.current || seq !== requestSeqRef.current) return;
      setLoading(true);
      const data = await fetchYandexSuggestions(text, suggestLang);
      if (!isMountedRef.current || seq !== requestSeqRef.current) return;
      setResults(data.slice(0, MAX_VISIBLE_SUGGESTIONS));
      setOpen(data.length > 0);
      setLoading(false);
    }, DEBOUNCE_MS);
  };

  const handleSelect = (r: SuggestResult) => {
    const parsed = parseYandexAddress(r.address?.component ?? []);
    onSelect(parsed);
    setQuery(r.title.text);
    setResults([]);
    setOpen(false);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder={placeholder ?? t('addresses.autocompletePlaceholder')}
          placeholderTextColor={COLORS.textMuted}
          value={query}
          onChangeText={handleChange}
          autoCorrect={false}
          autoCapitalize="none"
        />
        {loading && (
          <ActivityIndicator size="small" color={COLORS.primary} style={styles.spinner} />
        )}
      </View>

      {open && (
        <View style={styles.dropdown}>
          {results.map((item, index) => (
            <TouchableOpacity
              key={`${item.title.text}-${index}`}
              style={[styles.item, index === results.length - 1 && styles.itemLast]}
              onPress={() => handleSelect(item)}
            >
              <Text style={styles.itemTitle}>{item.title.text}</Text>
              {item.subtitle?.text ? (
                <Text style={styles.itemSub}>{item.subtitle.text}</Text>
              ) : null}
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { zIndex: 10 },
  inputRow: { flexDirection: 'row', alignItems: 'center', position: 'relative' },
  input: {
    flex: 1,
    backgroundColor: COLORS.field,
    borderRadius: RADIUS.input,
    paddingVertical: 12,
    paddingHorizontal: 12,
    paddingRight: 40,
    fontSize: 15,
    fontFamily: FONTS.serif,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.cream,
  },
  spinner: { position: 'absolute', right: 12 },
  dropdown: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 4,
    shadowColor: COLORS.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  item: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  itemLast: { borderBottomWidth: 0 },
  itemTitle: { fontSize: 14, color: COLORS.cream, fontFamily: FONTS.serifMedium },
  itemSub: { fontSize: 12, color: COLORS.creamDim, marginTop: 2, fontFamily: FONTS.serif },
});

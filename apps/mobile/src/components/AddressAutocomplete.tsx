import { useEffect, useRef, useState } from 'react';
import {
  View, TextInput, Text, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import {
  fetchAddressSuggestions,
  resolveSuggestion,
  toFormFields,
  type AddressFields,
  type SuggestStatus,
} from '@/lib/addressSuggest';
import type { AddressSuggestion, Country } from '@/types';

const DEBOUNCE_MS = 300;
const MIN_QUERY_LENGTH = 3;
// Keeps the in-flow dropdown from pushing the whole form off-screen.
const MAX_VISIBLE_SUGGESTIONS = 5;

interface Props {
  /** Suggestions are limited to this country; a change clears the list. */
  country: Country;
  /** Called with the picked suggestion's fields, then once more if the lookup adds the point. */
  onSelect: (fields: AddressFields) => void;
  placeholder?: string;
}

/**
 * "Find address" field over the API's standardised suggestions (DaData).
 * Picking one fills the form; the fields below stay editable, and when
 * suggestions are unavailable the hint says so and the buyer types by hand.
 */
export function AddressAutocomplete({ country, onSelect, placeholder }: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AddressSuggestion[]>([]);
  const [status, setStatus] = useState<SuggestStatus>('idle');
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Monotonic sequence number: only the response matching the latest request
  // may update state, so out-of-order network responses are ignored.
  const requestSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      // Invalidate any in-flight request so it can never setState after unmount.
      requestSeqRef.current += 1;
    };
  }, []);

  // The list belongs to one country: switching it starts over.
  useEffect(() => {
    requestSeqRef.current += 1;
    setResults([]);
    setOpen(false);
    setStatus('idle');
  }, [country]);

  const handleChange = (text: string) => {
    setQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    // Any earlier in-flight fetch is now stale.
    requestSeqRef.current += 1;
    if (text.trim().length < MIN_QUERY_LENGTH) {
      setResults([]);
      setOpen(false);
      setStatus('idle');
      return;
    }
    const seq = requestSeqRef.current;
    setStatus('loading');
    debounceRef.current = setTimeout(async () => {
      if (!isMountedRef.current || seq !== requestSeqRef.current) return;
      const answer = await fetchAddressSuggestions(country, text);
      if (!isMountedRef.current || seq !== requestSeqRef.current) return;
      setResults(answer.suggestions.slice(0, MAX_VISIBLE_SUGGESTIONS));
      setOpen(answer.suggestions.length > 0);
      setStatus(answer.status);
    }, DEBOUNCE_MS);
  };

  const handleSelect = async (picked: AddressSuggestion) => {
    requestSeqRef.current += 1;
    setQuery(picked.value);
    setResults([]);
    setOpen(false);
    setStatus('picked');
    onSelect(toFormFields(picked));
    const resolved = await resolveSuggestion(country, picked);
    if (!isMountedRef.current || resolved === picked) return;
    onSelect(toFormFields(resolved));
  };

  const hint =
    status === 'unavailable' ? t('addresses.suggestUnavailable')
    : status === 'empty' ? t('addresses.suggestNone')
    : status === 'picked' ? t('addresses.standardised')
    : null;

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
          accessibilityLabel={t('addresses.autocompletePlaceholder')}
        />
        {status === 'loading' ? (
          <ActivityIndicator size="small" color={COLORS.primary} style={styles.spinner} />
        ) : null}
      </View>

      {open ? (
        <View style={styles.dropdown}>
          {results.map((item, index) => (
            <TouchableOpacity
              key={item.unrestrictedValue}
              style={[styles.item, index === results.length - 1 && styles.itemLast]}
              onPress={() => handleSelect(item)}
              accessibilityRole="button"
            >
              <Text style={styles.itemTitle}>{item.value}</Text>
              <Text style={styles.itemSub} numberOfLines={1}>{item.unrestrictedValue}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {hint ? (
        <View style={styles.hintRow}>
          {status === 'picked' ? (
            <Ionicons name="checkmark-circle" size={14} color={COLORS.success} />
          ) : null}
          <Text style={[styles.hint, status === 'picked' && styles.hintOk]}>{hint}</Text>
        </View>
      ) : null}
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
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, marginBottom: 2 },
  hint: { fontSize: 12, color: COLORS.creamDim, fontFamily: FONTS.serif, flexShrink: 1 },
  hintOk: { color: COLORS.success },
});

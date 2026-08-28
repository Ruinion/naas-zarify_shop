import { useState, useRef } from 'react';
import {
  View, TextInput, Text, FlatList, TouchableOpacity,
  StyleSheet, ActivityIndicator,
} from 'react-native';
import { COLORS } from '@/lib/config';
import { fetchYandexSuggestions, parseYandexAddress, type SuggestResult, type ParsedAddress } from '@/lib/yandexSuggest';

interface Props {
  onSelect: (addr: ParsedAddress) => void;
  lang?: string;
  placeholder?: string;
}

export function AddressAutocomplete({ onSelect, lang = 'ru_RU', placeholder = 'Start typing address…' }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SuggestResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleChange = (text: string) => {
    setQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (text.length < 3) { setResults([]); setOpen(false); return; }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      const data = await fetchYandexSuggestions(text, lang);
      setResults(data);
      setOpen(data.length > 0);
      setLoading(false);
    }, 300);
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
          placeholder={placeholder}
          placeholderTextColor={COLORS.gray400}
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
          <FlatList
            data={results}
            keyExtractor={(_, i) => String(i)}
            keyboardShouldPersistTaps="always"
            scrollEnabled={false}
            renderItem={({ item, index }) => (
              <TouchableOpacity
                style={[styles.item, index === results.length - 1 && styles.itemLast]}
                onPress={() => handleSelect(item)}
              >
                <Text style={styles.itemTitle}>{item.title.text}</Text>
                {item.subtitle?.text ? (
                  <Text style={styles.itemSub}>{item.subtitle.text}</Text>
                ) : null}
              </TouchableOpacity>
            )}
          />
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
    backgroundColor: COLORS.gray100,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    paddingRight: 40,
    fontSize: 15,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    color: COLORS.gray800,
  },
  spinner: { position: 'absolute', right: 12 },
  dropdown: {
    backgroundColor: COLORS.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.gray200,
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
    borderBottomColor: COLORS.gray200,
  },
  itemLast: { borderBottomWidth: 0 },
  itemTitle: { fontSize: 14, color: COLORS.gray800, fontWeight: '500' },
  itemSub: { fontSize: 12, color: COLORS.gray600, marginTop: 2 },
});

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { productsApi } from '@/lib/api';
import { requireAuthentication } from '@/lib/authGate';
import { useCartStore } from '@/store/cart';
import { useFavoritesStore } from '@/store/favorites';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import { contentFontFamily, isolateContent } from '@/lib/contentLang';
import { toAsciiDigits } from '@/lib/formatters';
import { resolveAppLanguage } from '@/lib/language';
import { queryKeys } from '@/lib/queryKeys';
import { directional, isolateLTR, leading, tracking } from '@/lib/rtl';
import { maxLotQuantity, roundToLot, ceilToLot, stepLot } from '@zarify/shared-types';
import { useCatalogPrice } from '@/lib/usePrice';
import { activeTierIndex, isDiscounted, lineTotal, resolveUnitPrice } from '@/lib/pricing';
import { formatRating, ratingCountLabel } from '@/lib/rating';
import { galleryMedia } from '@/lib/gallery';
import { ImageGallery } from '@/components/ImageGallery';
import { PlaceholderImage } from '@/components/PlaceholderImage';
import { RatingStars } from '@/components/RatingStars';
import { ProductDetailSkeleton } from '@/components/Skeleton';
import { useToast } from '@/components/Toast';

// Stack header height below the status bar; KeyboardAvoidingView needs it so
// the padding it adds matches the real distance to the screen bottom.
const HEADER_HEIGHT = 44;
// Breathing room between the measured sticky footer and the toast pill.
const TOAST_FOOTER_GAP = 8;
// Prototype footer stepper: 48pt-wide buttons in a 52pt-tall soft box.
const STEPPER_BUTTON_WIDTH = 48;
const STEPPER_HEIGHT = 52;
const CTA_HEIGHT = 52;
const THUMB_SIZE = 72;
const HEADER_BUTTON_SIZE = 44;

interface FooterStepperProps {
  value: number;
  /** The B2B lot (minimum order quantity): the value is always whole lots. */
  lot: number;
  /** When the line is already in the cart, hitting the minimum removes it. */
  inCart: boolean;
  onDecrement: () => void;
  onIncrement: () => void;
  onCommit: (next: number) => void;
}

/**
 * Prototype footer stepper: [−][ qty ][+] in one soft box; − and + move one
 * lot. The middle is a number-pad input so a buyer can type "500" instead of
 * tapping; it rounds to the nearest lot. The decrement turns into a trash icon
 * once a cart line sits at its minimum.
 */
function FooterStepper({ value, lot, inCart, onDecrement, onIncrement, onCommit }: FooterStepperProps) {
  const { t } = useTranslation();
  const [text, setText] = useState(String(value));

  // Keep the typed text in sync when the value changes from outside
  // (stepper buttons, tier chips, store-side clamping).
  useEffect(() => {
    setText(String(value));
  }, [value]);

  const atMinimum = value <= lot;
  const showTrash = inCart && atMinimum;
  const canDecrement = inCart || !atMinimum;
  const canIncrement = value < maxLotQuantity(lot);

  const commitTypedValue = () => {
    const parsed = Number.parseInt(text, 10);
    const next = roundToLot(parsed, lot);
    setText(String(next));
    if (next !== value) onCommit(next);
  };

  return (
    <View style={styles.stepper}>
      <TouchableOpacity
        style={styles.stepperBtn}
        onPress={onDecrement}
        disabled={!canDecrement}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityLabel={showTrash ? t('cart.remove') : t('common.decrease')}
      >
        {showTrash ? (
          <Ionicons name="trash-outline" size={20} color={COLORS.cream} />
        ) : (
          <Ionicons name="remove" size={24} color={canDecrement ? COLORS.cream : COLORS.textMuted} />
        )}
      </TouchableOpacity>

      <TextInput
        style={styles.stepperValue}
        value={text}
        // Persian keyboards emit ۰–۹; normalise before stripping non-digits.
        onChangeText={(next) => setText(toAsciiDigits(next).replace(/[^0-9]/g, ''))}
        onBlur={commitTypedValue}
        onSubmitEditing={commitTypedValue}
        keyboardType="number-pad"
        returnKeyType="done"
        selectTextOnFocus
        maxLength={4}
        accessibilityLabel={t('product.quantity')}
      />

      <TouchableOpacity
        style={styles.stepperBtn}
        onPress={onIncrement}
        disabled={!canIncrement}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityLabel={t('common.increase')}
      >
        <Ionicons name="add" size={24} color={canIncrement ? COLORS.cream : COLORS.textMuted} />
      </TouchableOpacity>
    </View>
  );
}

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const language = resolveAppLanguage(i18n.language);
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  // Every price on this screen is a catalog price (yuan).
  const price = useCatalogPrice();
  const addItem = useCartStore((s) => s.addItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  // The cart line for this product, if any: once it exists the footer
  // stepper edits it directly and the CTA turns into "Cart →".
  const cartItem = useCartStore((s) => s.items.find((i) => i.product.id === id));
  const isFavorite = useFavoritesStore((s) => s.items.some((p) => p.id === id));
  const toggleFavorite = useFavoritesStore((s) => s.toggle);
  // The sticky footer is measured on layout (stepper + CTA + safe area) so
  // the toast always clears it — whether the CTA label wraps or the user
  // runs a larger accessibility font.
  const [footerHeight, setFooterHeight] = useState(0);
  const { toast, showToast } = useToast(footerHeight + TOAST_FOOTER_GAP);

  const { data: product, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.catalog.product(language, id),
    queryFn: () => productsApi.get(id),
    enabled: !!id,
  });

  // Quantity picked before the product is in the cart; after that the cart
  // line is the source of truth.
  const [draftQty, setDraftQty] = useState(1);
  const quantityInitializedFor = useRef<string | null>(null);

  const handleToggleFavorite = useCallback(() => {
    if (!product) return;
    Haptics.selectionAsync();
    toggleFavorite(product);
    showToast(t(isFavorite ? 'favorites.removed' : 'favorites.added'));
  }, [product, isFavorite, toggleFavorite, showToast, t]);

  const handleShare = useCallback(async () => {
    if (!product) return;
    try {
      await Share.share({ message: `${product.name} · ${product.sku}` });
    } catch (error) {
      if (__DEV__) console.warn('[share] failed:', error);
      showToast(t('common.error'));
    }
  }, [product, showToast, t]);

  useEffect(() => {
    if (!product) return;
    navigation.setOptions({
      // Isolated like the on-page title: the header lays out with the session
      // direction, so an untranslated Russian name needs the same treatment.
      title: isolateContent(product.name, product.nameLang),
      headerRight: () => (
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={handleShare}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityLabel={t('productPage.share')}
          >
            <Ionicons name="share-social-outline" size={22} color={COLORS.cream} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={handleToggleFavorite}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityLabel={t(isFavorite ? 'favorites.removeLabel' : 'favorites.addLabel')}
            accessibilityState={{ selected: isFavorite }}
          >
            <Ionicons
              name={isFavorite ? 'heart' : 'heart-outline'}
              size={22}
              color={isFavorite ? COLORS.primary : COLORS.cream}
            />
          </TouchableOpacity>
        </View>
      ),
    });
    // Initialize the draft quantity once per product id — refetches must not
    // reset it.
    if (quantityInitializedFor.current !== product.id) {
      quantityInitializedFor.current = product.id;
      setDraftQty(product.minOrderQty);
    }
  }, [product, navigation, isFavorite, handleShare, handleToggleFavorite, t]);

  if (isLoading) return <ProductDetailSkeleton />;

  if (isError || !product) {
    return (
      <View style={styles.centered}>
        <Ionicons name="alert-circle-outline" size={44} color={COLORS.textMuted} />
        <Text style={styles.errorText}>{t('common.error')}</Text>
        <Text style={styles.errorHint}>{t('common.genericError')}</Text>
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={() => refetch()}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={t('common.retry')}
        >
          <Text style={styles.retryBtnText}>{t('common.retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const inStock = product.inStock;
  const minQty = product.minOrderQty;
  const quantity = cartItem ? cartItem.quantity : draftQty;
  // Volume discount: the unit price follows the selected quantity through
  // the tiers (same rule as the API's cart pricing), so the big price, the
  // active chip and the CTA total always agree.
  const unitPrice = resolveUnitPrice(product, quantity);
  const discounted = isDiscounted(product, quantity);
  const discountPct = Math.round((1 - unitPrice / product.price) * 100);
  const total = lineTotal(product, quantity);
  const sortedTiers = [...(product.priceTiers ?? [])].sort((a, b) => a.minQty - b.minQty);
  // Base price + tiers as one chip row; the active chip is the deepest one
  // whose minQty the selected quantity reaches (index 0 = base price).
  const tierChips = [{ minQty, price: product.price }, ...sortedTiers];
  const activeChip = activeTierIndex(product, quantity) + 1;
  const gallery = galleryMedia(product);
  const hasThumbs = gallery.length > 1;
  const hasDescription = product.description.trim().length > 0;
  const nameFont = contentFontFamily(product.nameLang);
  const descriptionFont = contentFontFamily(product.descriptionLang);

  const setQuantity = (next: number) => {
    const clamped = roundToLot(next, minQty);
    if (cartItem) {
      updateQuantity(cartItem.id, clamped);
    } else {
      setDraftQty(clamped);
    }
  };

  const handleDecrement = () => {
    if (cartItem && quantity <= minQty) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      removeItem(cartItem.id);
      setDraftQty(minQty);
      return;
    }
    setQuantity(stepLot(quantity, minQty, -1));
  };

  const handleIncrement = () => setQuantity(stepLot(quantity, minQty, 1));

  const handleAddToCart = async () => {
    if (!(await requireAuthentication(`/product/${product.id}`))) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    addItem(product, quantity);
    showToast(t('product.addedToCart'));
  };

  const handleGoToCart = () => router.push('/(tabs)/cart');

  const handleFooterLayout = (event: LayoutChangeEvent) => {
    setFooterHeight(event.nativeEvent.layout.height);
  };

  const renderCta = () => {
    if (!inStock) {
      return (
        <View
          style={[styles.cta, styles.ctaDisabled]}
          accessibilityRole="button"
          accessibilityState={{ disabled: true }}
          accessibilityLabel={t('product.outOfStock')}
        >
          <Text style={[styles.ctaText, styles.ctaTextDisabled]} numberOfLines={1}>
            {t('product.outOfStock')}
          </Text>
        </View>
      );
    }
    if (cartItem) {
      return (
        <TouchableOpacity
          style={[styles.cta, styles.ctaRow]}
          onPress={handleGoToCart}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={t('productPage.goToCart')}
        >
          <Text style={[styles.ctaText, styles.ctaGoText]} numberOfLines={1}>
            {t('productPage.goToCart')}
          </Text>
          <Ionicons name={directional('arrow-forward', 'arrow-back')} size={18} color={COLORS.ink} />
        </TouchableOpacity>
      );
    }
    return (
      <TouchableOpacity
        style={styles.cta}
        onPress={handleAddToCart}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={t('a11y.labelPair', { label: t('product.addToCart'), value: price(total) })}
      >
        {/* Stacked: label / total / "qty × unit". The total gets its own
            line so an 8-digit amount shrinks instead of truncating. */}
        <Text style={styles.ctaLabel} numberOfLines={1}>
          {t('product.addToCart')}
        </Text>
        <Text
          style={styles.ctaAmount}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
        >
          {price(total)}
        </Text>
        <Text style={styles.ctaSub} numberOfLines={1}>
          {t('productPage.perUnitLine', { qty: quantity, price: price(unitPrice) })}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    // The quantity input sits in the sticky footer; on iOS the number pad
    // would cover it (and the CTA) without this, and the padding behaviour
    // lifts the whole footer instead of scrolling the gallery away.
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top + HEADER_HEIGHT}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <ImageGallery media={gallery} />

        {/* Price at the selected quantity + "/pc" + discount pill; the
            second line carries the B2B minimum and the stock state. */}
        <View style={styles.priceBlock}>
          <View style={styles.priceRow}>
            <Text style={styles.price} numberOfLines={1}>
              {price(unitPrice)}
            </Text>
            <Text style={styles.perUnit}>{t('b2b.perUnit')}</Text>
            {discounted && discountPct > 0 && (
              <View style={styles.discountChip}>
                <Text style={styles.discountChipText}>
                  {isolateLTR(t('b2b.discountPct', { pct: discountPct }))}
                </Text>
              </View>
            )}
          </View>
          {/* The prefix is one translated template so Persian owns the
              punctuation and order; the stock word stays a nested span
              because it turns red when the product is out of stock. */}
          <Text style={styles.stockLine}>
            {t('b2b.stockLinePrefix', { units: t('b2b.units', { count: minQty }) })}
            <Text style={!inStock && styles.stockOut}>
              {inStock ? t('b2b.inStock') : t('b2b.outOfStock')}
            </Text>
          </Text>
        </View>

        {/* Thumbnail strip. ImageGallery keeps its page index private, so the
            strip is display-only (as in the prototype) with the first frame
            marked active. */}
        {hasThumbs && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.thumbStrip}
          >
            {gallery.map((item, i) => (
              <View key={`${item.url}-${i}`} style={[styles.thumb, i === 0 && styles.thumbActive]}>
                {item.type === 'video' ? (
                  // No frame grab without another native module: a play tile.
                  <View style={styles.thumbVideo} accessibilityLabel={t('productPage.video')}>
                    <Ionicons name="play-circle" size={28} color={COLORS.cream} />
                  </View>
                ) : (
                  <PlaceholderImage uri={item.url} style={styles.thumbImage} />
                )}
              </View>
            ))}
          </ScrollView>
        )}

        {sortedTiers.length > 0 && (
          <View style={styles.softCard}>
            <Text style={styles.softTitle}>{t('b2b.volumeTitle')}</Text>
            <View style={styles.chipRow}>
              {tierChips.map((tier, i) => {
                const active = i === activeChip;
                return (
                  <TouchableOpacity
                    key={`${tier.minQty}-${tier.price}`}
                    style={[styles.chip, active && styles.chipActive]}
                    // A tier from 50 with a lot of 12 starts paying off at 60.
                    onPress={() => setQuantity(ceilToLot(tier.minQty, minQty))}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    {/* The "+" / "from" wording and the separator live in the
                        template; the price keeps its own bidi isolate from
                        formatPrice, so the chip reads correctly in Persian
                        without forcing the whole label left-to-right. */}
                    <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                      {t('b2b.tierChip', {
                        units: t('b2b.units', { count: tier.minQty }),
                        price: price(tier.price),
                      })}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        <View style={[styles.softCard, styles.infoCard]}>
          <Ionicons name="information-circle-outline" size={22} color={COLORS.cream} />
          <View style={styles.infoBody}>
            <Text style={styles.infoTitle}>{t('productPage.checkTitle')}</Text>
            <Text style={styles.infoText}>{t('productPage.checkBody')}</Text>
          </View>
        </View>

        {/* Name and description each carry their own language marker: a
            product can be translated while its description is not. */}
        <View style={styles.nameBlock}>
          <Text style={[styles.name, nameFont ? { fontFamily: nameFont } : null]}>
            {isolateContent(product.name, product.nameLang)}
          </Text>
          {typeof product.rating === 'number' ? (
            // The count is shown only when buyers have rated: the shop baseline
            // is never presented as buyers' ratings.
            <View
              style={styles.ratingRow}
              accessible
              accessibilityLabel={t('rating.a11y', { value: formatRating(product.rating, language) })}
            >
              <RatingStars value={product.rating} size={16} />
              <Text style={styles.ratingValue}>{formatRating(product.rating, language)}</Text>
              {product.ratingCount ? (
                <Text style={styles.ratingCount}>· {ratingCountLabel(t, language, product.ratingCount)}</Text>
              ) : null}
            </View>
          ) : null}
          {hasDescription && (
            <Text style={[styles.description, descriptionFont ? { fontFamily: descriptionFont } : null]}>
              {isolateContent(product.description, product.descriptionLang)}
            </Text>
          )}
        </View>

        <View style={styles.idBlock}>
          <Text style={styles.idCaption}>{t('productPage.productId')}</Text>
          <Text style={styles.sku} selectable>
            {product.sku}
          </Text>
        </View>
      </ScrollView>

      <View
        style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}
        onLayout={handleFooterLayout}
      >
        <View style={styles.footerRow}>
          {inStock && (
            <FooterStepper
              value={quantity}
              lot={minQty}
              inCart={!!cartItem}
              onDecrement={handleDecrement}
              onIncrement={handleIncrement}
              onCommit={setQuantity}
            />
          )}
          {renderCta()}
        </View>
      </View>

      {toast}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  scrollContent: { paddingBottom: 24 },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 24,
    backgroundColor: COLORS.surfaceDeep,
  },

  // Header actions (share + heart), 44pt targets around 22pt icons.
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  headerBtn: {
    width: HEADER_BUTTON_SIZE,
    height: HEADER_BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Price block
  priceBlock: { paddingHorizontal: 16, paddingTop: 16 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 },
  price: {
    fontSize: 30,
    fontFamily: FONTS.price,
    fontVariant: ['tabular-nums'],
    letterSpacing: tracking(-0.5),
    color: COLORS.primaryLight,
    flexShrink: 1,
  },
  perUnit: { fontSize: 16, fontFamily: FONTS.serifMedium, color: COLORS.creamDim },
  discountChip: {
    alignSelf: 'center',
    backgroundColor: COLORS.primaryTintStrong,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  discountChipText: { fontSize: 12, fontFamily: FONTS.serifSemiBold, color: COLORS.primaryLight },
  stockLine: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim, marginTop: 5 },
  stockOut: { color: COLORS.error, fontFamily: FONTS.serifMedium },

  // Thumbnail strip
  thumbStrip: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: RADIUS.card,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: COLORS.surfaceElevated,
  },
  thumbActive: { borderColor: COLORS.primary },
  thumbImage: { width: '100%', height: '100%' },
  thumbVideo: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceDeep,
  },

  // Soft cards: volume discount + "check the description" note.
  softCard: {
    marginHorizontal: 16,
    marginTop: 14,
    padding: 16,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.card,
  },
  softTitle: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  // 44pt minimum so every tier chip is a full touch target.
  chip: {
    minHeight: 44,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: RADIUS.button,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
  },
  chipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryTint },
  chipText: {
    fontSize: 13,
    fontFamily: FONTS.serifMedium,
    fontVariant: ['tabular-nums'],
    color: COLORS.cream,
  },
  chipTextActive: { color: COLORS.primaryLight },
  infoCard: { flexDirection: 'row', gap: 12 },
  infoBody: { flex: 1 },
  infoTitle: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.cream, marginBottom: 6 },
  // Line heights are the Inter values; leading() lifts them in Persian
  // sessions, where Vazirmatn's descenders and dots need ~1.6× the size.
  infoText: { fontSize: 13, lineHeight: leading(13, 19), fontFamily: FONTS.serif, color: COLORS.creamDim },

  // Name + description + product id
  nameBlock: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 8, gap: 10 },
  name: { fontSize: 22, lineHeight: leading(22, 28), fontFamily: FONTS.serifBold, color: COLORS.cream },
  ratingRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  ratingValue: { fontSize: 15, fontFamily: FONTS.serifBold, fontVariant: ['tabular-nums'], color: COLORS.cream },
  ratingCount: { fontSize: 14, fontFamily: FONTS.serif, color: COLORS.creamDim },
  description: { fontSize: 15, lineHeight: leading(15, 24), fontFamily: FONTS.serif, color: COLORS.creamDim },
  idBlock: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 },
  idCaption: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim, marginBottom: 3 },
  sku: { fontSize: 16, fontFamily: FONTS.serifSemiBold, color: COLORS.cream },

  // Sticky footer: stepper box + CTA on one row.
  footer: {
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: STEPPER_HEIGHT,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.surfaceElevated,
    overflow: 'hidden',
  },
  stepperBtn: {
    width: STEPPER_BUTTON_WIDTH,
    height: STEPPER_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: {
    minWidth: 44,
    height: STEPPER_HEIGHT,
    padding: 0,
    textAlign: 'center',
    fontSize: 17,
    fontFamily: FONTS.serifSemiBold,
    fontVariant: ['tabular-nums'],
    color: COLORS.cream,
  },
  // The add-to-cart CTA stacks three lines (label / total / per-unit) with
  // explicit line heights, so it grows past CTA_HEIGHT deterministically
  // instead of clipping; the single-line states stay at CTA_HEIGHT. The
  // line heights go through leading(), so the stack grows again in Persian
  // sessions (24 / 26 / 18) and the measured footer follows via onLayout.
  cta: {
    flex: 1,
    minHeight: CTA_HEIGHT,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  ctaRow: { flexDirection: 'row', gap: 8 },
  ctaDisabled: { backgroundColor: COLORS.surfaceElevated },
  ctaText: { fontSize: 16, fontFamily: FONTS.serifBold, color: COLORS.ink, flexShrink: 1 },
  ctaGoText: { fontSize: 17 },
  ctaLabel: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontSize: 15,
    lineHeight: leading(15, 18),
    fontFamily: FONTS.serifBold,
    color: COLORS.ink,
  },
  // Stretched to the CTA width so adjustsFontSizeToFit has a bound to fit.
  ctaAmount: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontSize: 16,
    lineHeight: leading(16, 20),
    fontFamily: FONTS.price,
    fontVariant: ['tabular-nums'],
    color: COLORS.ink,
  },
  ctaSub: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontSize: 11,
    lineHeight: leading(11, 14),
    fontFamily: FONTS.serifMedium,
    color: COLORS.ink,
    opacity: 0.72,
  },
  ctaTextDisabled: { color: COLORS.creamDim },

  // Error state — mirrors the Home empty state (icon + title + hint).
  errorText: {
    fontSize: 16,
    fontFamily: FONTS.serifSemiBold,
    color: COLORS.creamDim,
    marginTop: 6,
    textAlign: 'center',
  },
  errorHint: {
    fontSize: 13,
    fontFamily: FONTS.serif,
    color: COLORS.creamDim,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 12,
    minHeight: 44,
    paddingHorizontal: 24,
    borderRadius: RADIUS.button,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryBtnText: { color: COLORS.ink, fontSize: 15, fontFamily: FONTS.serifBold },
});

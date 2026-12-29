import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View, type ScrollView } from "react-native";
import { home } from "../i18n/home";
import { settings } from "../i18n/settings";
import type { AccountItem, CardItem } from "../services/family";
import { isSavingsAccount } from "../services/finance";
import { useTheme } from "../theme/theme-provider";
import { balanceCard, radius, spacing, typography } from "../theme/tokens";
import { formatCurrency, isNegativeMoney } from "../utils/currency";
import { formatDay } from "../utils/date";

type Slide = {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  name: string;
  kind: string;
  caption: string;
  /** Decimal string, or null on the "+ Nova" card. */
  amount: string | null;
  negative: boolean;
  onPress: () => void;
};

/** How many cards are visible behind the first one. */
const BEHIND = 2;
const SHRINK = 0.08;

/**
 * One card per account and credit card. The next ones sit behind the current
 * card, a little smaller, peeking out on its right; swiping brings them up.
 */
export function BalanceCarousel({
  accounts,
  cards,
  hidden,
  onAccount,
  onCard,
  onNew,
}: {
  accounts: AccountItem[];
  cards: CardItem[];
  hidden: boolean;
  onAccount: (account: AccountItem) => void;
  onCard: (card: CardItem) => void;
  onNew: () => void;
}) {
  const { colors } = useTheme();
  const scroll = useRef<ScrollView>(null);
  const [x] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
  const [current, setCurrent] = useState(0);
  const slides: Slide[] = [
    ...accounts.map((account) => ({
      key: `account-${account.id}`,
      icon: isSavingsAccount(account) ? ("cash-outline" as const) : ("wallet-outline" as const),
      color: account.color ?? colors.primary,
      name: account.name,
      kind: settings.accountTypes[account.type ?? ""] ?? home.account,
      caption: isNegativeMoney(account.currentBalance) ? home.overdrawn : home.balance,
      amount: account.currentBalance ?? "0",
      negative: isNegativeMoney(account.currentBalance),
      onPress: () => onAccount(account),
    })),
    ...cards.map((card) => {
      const invoice = card.invoices?.[0];
      return {
        key: `card-${card.id}`,
        icon: "card-outline" as const,
        color: card.color ?? colors.primary,
        name: card.name,
        kind: home.creditCard,
        caption: invoice ? home.invoiceDue(formatDay(invoice.dueDate)) : home.noInvoice,
        amount: invoice?.total ?? "0",
        negative: false,
        onPress: () => onCard(card),
      };
    }),
    {
      key: "new",
      icon: "add-circle-outline",
      color: colors.primary,
      name: home.newCard,
      kind: "",
      caption: home.newCardHint,
      amount: null,
      negative: false,
      onPress: onNew,
    },
  ];
  // Whole pixels: a fraction would make the cards stop between two positions.
  const cardWidth = Math.round(
    Math.min(balanceCard.maxWidth, width - BEHIND * balanceCard.peek - spacing.xs),
  );
  // An account may be removed while its card was on screen.
  const active = Math.min(current, slides.length - 1);
  const goTo = (index: number) => {
    setCurrent(index);
    scroll.current?.scrollTo({ x: index * cardWidth, animated: true });
  };

  return (
    <View
      style={{ gap: spacing.sm }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <Animated.ScrollView
          ref={scroll}
          horizontal
          accessibilityLabel={home.carousel}
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardWidth}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], {
            useNativeDriver: true,
            listener: (event: { nativeEvent: { contentOffset: { x: number } } }) =>
              setCurrent(Math.round(event.nativeEvent.contentOffset.x / cardWidth)),
          })}
          contentContainerStyle={{
            width: slides.length * cardWidth + (width - cardWidth),
          }}
        >
          {slides.map((slide, index) => {
            // From "three cards behind" (invisible) to "in front".
            const depths = Array.from({ length: BEHIND + 2 }, (_, step) => BEHIND + 1 - step);
            const between = (output: (depth: number) => number, last?: number) =>
              x.interpolate({
                inputRange: depths.map((depth) => (index - depth) * cardWidth),
                outputRange: depths.map((depth) =>
                  depth === BEHIND + 1 && last !== undefined ? last : output(depth),
                ),
                extrapolate: "clamp",
              });
            const step = balanceCard.peek - cardWidth * (1 - SHRINK / 2);
            return (
              <Animated.View
                key={slide.key}
                style={{
                  width: cardWidth,
                  zIndex: slides.length - index,
                  opacity: between(() => 1, 0),
                  transform: [
                    { translateX: between((depth) => depth * step) },
                    { scale: between((depth) => 1 - SHRINK * depth) },
                  ],
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={[
                    slide.name,
                    slide.kind,
                    slide.caption,
                    slide.amount && !hidden ? formatCurrency(slide.amount) : null,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  onPress={() => (index === active ? slide.onPress() : goTo(index))}
                  style={[
                    styles.card,
                    slide.amount === null
                      ? {
                          backgroundColor: colors.surface,
                          borderColor: colors.primary,
                          borderWidth: 1,
                          borderStyle: "dashed",
                        }
                      : { backgroundColor: slide.color },
                  ]}
                >
                  {slide.amount === null ? (
                    <View style={styles.newCard}>
                      <Ionicons name={slide.icon} size={34} color={colors.primary} />
                      <Text style={{ color: colors.primary, fontWeight: "800", fontSize: typography.body }}>
                        {slide.name}
                      </Text>
                      <Text style={{ color: colors.textMuted, fontSize: typography.label, textAlign: "center" }}>
                        {slide.caption}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.shade}>
                      <View style={styles.top}>
                        <Ionicons name={slide.icon} size={22} color={balanceCard.text} />
                        <View style={{ flex: 1 }}>
                          <Text numberOfLines={1} style={styles.name}>
                            {slide.name}
                          </Text>
                          <Text numberOfLines={1} style={styles.muted}>
                            {slide.kind}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={balanceCard.textMuted} />
                      </View>
                      <View>
                        <Text numberOfLines={1} style={styles.muted}>
                          {slide.caption}
                        </Text>
                        <Text
                          adjustsFontSizeToFit
                          numberOfLines={1}
                          style={[
                            styles.amount,
                            slide.negative && !hidden && { color: balanceCard.negative },
                          ]}
                        >
                          {formatCurrency(slide.amount, hidden)}
                        </Text>
                      </View>
                    </View>
                  )}
                </Pressable>
              </Animated.View>
            );
          })}
        </Animated.ScrollView>
      ) : (
        <View style={{ height: balanceCard.height }} />
      )}
      {slides.length > 1 ? (
        <View style={styles.dots}>
          {slides.map((slide, index) => (
            <Pressable
              key={slide.key}
              accessibilityRole="button"
              accessibilityLabel={home.showCard(slide.name)}
              accessibilityState={{ selected: index === active }}
              hitSlop={{ top: spacing.sm, bottom: spacing.sm, left: 3, right: 3 }}
              onPress={() => goTo(index)}
              style={[
                styles.dot,
                {
                  width: index === active ? 18 : 8,
                  backgroundColor: index === active ? colors.primary : colors.border,
                },
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    height: balanceCard.height,
    borderRadius: radius.xl,
    overflow: "hidden",
  },
  shade: {
    flex: 1,
    justifyContent: "space-between",
    backgroundColor: balanceCard.shade,
    padding: spacing.lg,
  },
  newCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xxs,
    padding: spacing.lg,
  },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  name: { color: balanceCard.text, fontWeight: "800", fontSize: typography.body },
  muted: { color: balanceCard.textMuted, fontSize: typography.caption },
  amount: {
    color: balanceCard.text,
    fontWeight: "800",
    fontSize: typography.display,
    letterSpacing: -1,
  },
  dots: { flexDirection: "row", justifyContent: "center", gap: 6 },
  dot: { height: 8, borderRadius: radius.pill },
});

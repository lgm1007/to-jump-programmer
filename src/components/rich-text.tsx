import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, useMemo } from 'react';
import { ScrollView, StyleSheet, Text as RNText, View, type StyleProp, type ViewStyle } from 'react-native';

import { parseMarkdown } from '@/lib/markdown';
import { useColors } from '@/theme/theme-provider';
import { radius, spacing, typography, type TypographyVariant } from '@/theme/tokens';

import { CodeBlock } from './code-block';
import { DiagramView } from './diagram';
import { InlineText } from './inline-text';
import type { HeadingLevel } from './ui/text';

export { Inline, InlineText } from './inline-text';

export function RichText({
  text,
  variant = 'body',
  color,
  style,
  codeFontSize = 12.5,
  headingLevel = 3,
}: {
  text: string;
  variant?: TypographyVariant;
  color?: string;
  style?: StyleProp<ViewStyle>;
  codeFontSize?: number;
  /** '###' 소제목의 제목 단계 — 화면의 섹션 제목(SectionHeader, h2) 아래에 오면 3, 본문이 곧 화면 전체(레슨 · 소개)면 2 */
  headingLevel?: HeadingLevel;
}) {
  const c = useColors();
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  const textColor = color ?? c.text;
  // 긴 설명 글은 줄 사이를 넉넉히 둔다 — 한글 본문은 글자 크기의 1.6배쯤이 읽기 편하다
  const leading = { lineHeight: Math.round((typography[variant].fontSize ?? 16) * 1.62) };
  return (
    <View style={[styles.container, style]}>
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'paragraph':
            return (
              <InlineText
                key={i}
                variant={variant}
                color={textColor}
                style={leading}
                spans={b.lines.flatMap((line, li) => (li === 0 ? line : [{ text: '\n' }, ...line]))}
              />
            );
          case 'heading':
            return (
              <InlineText
                key={i}
                variant="headline"
                color={textColor}
                spans={b.spans}
                heading={headingLevel}
                style={i > 0 ? styles.headingGap : undefined}
              />
            );
          case 'bullet':
            return (
              <View key={i} style={styles.list}>
                {b.items.map((spans, j) => (
                  <View key={j} style={styles.listItem}>
                    <RNText style={[typography[variant], leading, { color: c.textTertiary, width: 14 }]}>•</RNText>
                    <View style={{ flex: 1 }}>
                      <InlineText variant={variant} color={textColor} style={leading} spans={spans} />
                    </View>
                  </View>
                ))}
              </View>
            );
          case 'ordered':
            return (
              <View key={i} style={styles.list}>
                {b.items.map((item, j) => (
                  <View key={j} style={styles.listItem}>
                    <RNText style={[typography[variant], leading, { color: c.primary, fontWeight: '700', minWidth: 20 }]}>{item.n}.</RNText>
                    <View style={{ flex: 1 }}>
                      <InlineText variant={variant} color={textColor} style={leading} spans={item.spans} />
                    </View>
                  </View>
                ))}
              </View>
            );
          case 'quote':
            return (
              <View key={i} style={[styles.quote, { backgroundColor: c.primarySoft }]}>
                <Ionicons name="bulb" size={16} color={c.primary} style={{ marginTop: 3 }} />
                <View style={{ flex: 1 }}>
                  <InlineText
                    variant={variant === 'body' ? 'callout' : variant}
                    color={textColor}
                    spans={b.lines.flatMap((line, li) => (li === 0 ? line : [{ text: '\n' }, ...line]))}
                  />
                </View>
              </View>
            );
          case 'code':
            return <CodeBlock key={i} code={b.code} language={b.lang} fontSize={codeFontSize} />;
          case 'diagram':
            // 읽지 못한 다이어그램(검증에서 걸러지지만)은 원문을 그대로 보여 준다
            return b.diagram ? (
              <DiagramView key={i} diagram={b.diagram} variant={variant} />
            ) : (
              <CodeBlock key={i} code={b.source} language="json" fontSize={codeFontSize} />
            );
          case 'table':
            return (
              <ScrollView key={i} horizontal showsHorizontalScrollIndicator={false}>
                <View style={[styles.table, { borderColor: c.border }]}>
                  <View style={[styles.tr, { backgroundColor: c.surfaceAlt, borderColor: c.border }]}>
                    {b.header.map((cell, k) => (
                      <View key={k} style={[styles.td, { borderColor: c.border }, k === 0 && styles.firstCol]}>
                        <InlineText variant="captionStrong" color={textColor} spans={cell} />
                      </View>
                    ))}
                  </View>
                  {b.rows.map((row, r) => (
                    <View key={r} style={[styles.tr, { borderColor: c.border }]}>
                      {b.header.map((_, k) => (
                        <View key={k} style={[styles.td, { borderColor: c.border }, k === 0 && styles.firstCol]}>
                          <InlineText variant="caption" color={textColor} spans={row[k] ?? []} />
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            );
          default:
            return <Fragment key={i} />;
        }
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  // 소제목 위를 넓게 띄워 섹션이 바뀌는 곳이 한눈에 보이게 한다
  headingGap: { marginTop: spacing.md },
  list: { gap: 8 },
  listItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  quote: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: radius.md },
  table: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.sm, overflow: 'hidden' },
  tr: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  td: { width: 132, paddingHorizontal: 10, paddingVertical: 8, borderLeftWidth: StyleSheet.hairlineWidth },
  firstCol: { borderLeftWidth: 0, width: 116 },
});

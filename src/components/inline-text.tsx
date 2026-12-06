import { useMemo } from 'react';
import { Text as RNText, type StyleProp, type TextStyle } from 'react-native';

import { parseInline, type InlineSpan } from '@/lib/markdown';
import { useColors } from '@/theme/theme-provider';
import { fonts, typography, type TypographyVariant } from '@/theme/tokens';

import { headingProps, type HeadingLevel } from './ui/text';

/* 인라인 마크다운(**굵게**, `코드`) 글자 — RichText 와 다이어그램이 함께 쓴다 (rich-text.tsx 가 다시 내보냄) */

export function InlineText({
  spans,
  variant = 'body',
  color,
  style,
  numberOfLines,
  heading,
}: {
  spans: InlineSpan[];
  variant?: TypographyVariant;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  /** 제목 단계 (웹에서 <h2> · <h3>) */
  heading?: HeadingLevel;
}) {
  const c = useColors();
  const base = typography[variant];
  return (
    <RNText {...headingProps(heading)} style={[base, { color: color ?? c.text }, style]} numberOfLines={numberOfLines}>
      {spans.map((s, i) =>
        s.code ? (
          <RNText
            key={i}
            style={{
              fontFamily: fonts.mono,
              fontSize: (base.fontSize ?? 16) - 1.5,
              color: c.codeKeyword,
              backgroundColor: c.codeBg,
              fontWeight: s.bold ? '700' : '400',
            }}>
            {` ${s.text} `}
          </RNText>
        ) : (
          <RNText key={i} style={s.bold ? { fontWeight: '700', color: color ?? c.text } : undefined}>
            {s.text}
          </RNText>
        ),
      )}
    </RNText>
  );
}

/** 인라인 마크다운(굵게·코드)만 있는 한 줄 텍스트 */
export function Inline({
  text,
  variant = 'body',
  color,
  style,
  numberOfLines,
}: {
  text: string;
  variant?: TypographyVariant;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const spans = useMemo(() => parseInline(text), [text]);
  return <InlineText spans={spans} variant={variant} color={color} style={style} numberOfLines={numberOfLines} />;
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, useMemo } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import {
  countLeaves,
  describeDiagram,
  sequenceSpan,
  sequenceTextBand,
  timelinePos,
  timelineTicks,
  treeDepth,
  treeLinks,
  treeRow,
  type Diagram,
  type DiagramBox,
  type DiagramTone,
  type FlowDiagram,
  type LayersDiagram,
  type SequenceDiagram,
  type TimelineDiagram,
  type TreeDiagram,
} from '@/lib/diagram';
import { useColors } from '@/theme/theme-provider';
import { radius, spacing, type TypographyVariant } from '@/theme/tokens';

import { Inline } from './inline-text';
import { Text } from './ui/text';

/* 다이어그램 문법(lib/diagram.ts)을 그린다 — 상자는 View(글자 자동 줄바꿈), 선 · 화살표만 SVG · 아이콘. 위치는 모두 퍼센트 */

type Colors = ReturnType<typeof useColors>;

/** 본문 글자 크기(레슨의 '가' 설정)에 맞춘 상자 글자 크기 */
interface Sizes {
  label: TypographyVariant;
  note: TypographyVariant;
}

function toneColors(c: Colors, tone: DiagramTone = 'default') {
  switch (tone) {
    case 'primary':
      return { bg: c.csSoft, border: c.cs, text: c.text };
    case 'success':
      return { bg: c.successSoft, border: c.success, text: c.text };
    case 'warning':
      return { bg: c.warningSoft, border: c.warning, text: c.text };
    case 'danger':
      return { bg: c.dangerSoft, border: c.danger, text: c.text };
    case 'muted':
      return { bg: 'transparent', border: c.border, text: c.textTertiary };
    default:
      return { bg: c.surfaceAlt, border: c.borderStrong, text: c.text };
  }
}

function Box({ box, size, style }: { box: DiagramBox; size: Sizes; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const t = toneColors(c, box.tone);
  return (
    <View style={[styles.box, { backgroundColor: t.bg, borderColor: t.border }, style]}>
      <Inline text={box.label} variant={size.label} color={t.text} style={styles.boxLabel} />
      {box.note ? <Inline text={box.note} variant={size.note} color={c.textSecondary} style={styles.center} /> : null}
    </View>
  );
}

/** 위에서 아래로 내려가는 화살표 (옆에 짧은 글) */
function DownArrow({ label, size }: { label?: string; size: Sizes }) {
  const c = useColors();
  return (
    <View style={styles.downArrow}>
      <View style={{ flex: 1 }} />
      <View style={{ alignItems: 'center', width: 24 }}>
        <View style={{ width: 2, height: 10, backgroundColor: c.textTertiary }} />
        <Ionicons name="chevron-down" size={16} color={c.textTertiary} style={{ marginTop: -6 }} />
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        {label ? <Inline text={label} variant={size.note} color={c.textSecondary} /> : null}
      </View>
    </View>
  );
}

function FlowView({ d, size }: { d: FlowDiagram; size: Sizes }) {
  const c = useColors();
  return (
    <View>
      {d.steps.map((s, i) => (
        <Fragment key={i}>
          {i > 0 && <DownArrow label={s.arrow} size={size} />}
          {s.items?.length ? (
            <View style={{ gap: 6 }}>
              {s.label ? <Inline text={s.label} variant={size.note} color={c.textSecondary} style={[styles.center, styles.bold]} /> : null}
              <View style={styles.row}>
                {s.items.map((b, k) => (
                  <Box key={k} box={b} size={size} style={{ flex: 1 }} />
                ))}
              </View>
            </View>
          ) : (
            <Box box={{ label: s.label ?? '', note: s.note, tone: s.tone }} size={size} />
          )}
        </Fragment>
      ))}
    </View>
  );
}

/** 가로 화살표 선 — 응답(reply)은 점선 */
function HArrow({ toRight, dashed, color }: { toRight: boolean; dashed?: boolean; color: string }) {
  const line = (
    <View style={{ flex: 1 }}>
      <Svg width="100%" height={8}>
        <Line x1="0" y1="4" x2="100%" y2="4" stroke={color} strokeWidth={1.6} strokeDasharray={dashed ? '5 4' : undefined} />
      </Svg>
    </View>
  );
  return (
    <View style={styles.hArrow}>
      {!toRight && <Ionicons name="caret-back" size={12} color={color} style={{ marginRight: -5 }} />}
      {line}
      {toRight && <Ionicons name="caret-forward" size={12} color={color} style={{ marginLeft: -5 }} />}
    </View>
  );
}

/** 가로 구간(0~1)에만 내용을 두는 줄 */
function Band({ left, right, children }: { left: number; right: number; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ flex: left }} />
      <View style={{ flex: right - left, paddingHorizontal: 2 }}>{children}</View>
      <View style={{ flex: 1 - right }} />
    </View>
  );
}

function SequenceView({ d, size }: { d: SequenceDiagram; size: Sizes }) {
  const c = useColors();
  const n = d.actors.length;
  return (
    <View>
      <View style={styles.row}>
        {d.actors.map((a) => (
          // 참여자가 4명이면 칸이 좁아 이름이 글자 단위로 접히므로 글자 · 여백을 줄인다
          <Box key={a} box={{ label: a, tone: 'primary' }} size={n >= 4 ? { label: size.note, note: size.note } : size} style={[{ flex: 1 }, n >= 4 && { paddingHorizontal: 3 }]} />
        ))}
      </View>
      <View style={{ paddingVertical: 4 }}>
        {d.actors.map((a, i) => (
          <View key={a} style={[styles.lifeline, { left: `${((i + 0.5) / n) * 100}%`, backgroundColor: c.border }]} />
        ))}
        {d.messages.map((m, i) => {
          if (m.from === undefined && m.to === undefined) {
            return (
              <View key={i} style={[styles.seqNote, { borderColor: c.borderStrong, backgroundColor: c.surface }]}>
                <Inline text={m.note ?? ''} variant={size.note} color={c.textSecondary} style={styles.center} />
              </View>
            );
          }
          const span = sequenceSpan(d, m);
          const color = m.reply ? c.textTertiary : c.cs;
          // 글은 화살표 폭에 갇히지 않게, 화살표 가운데를 기준으로 화면 안에서 쓸 수 있는 만큼 넓힌다
          const text = sequenceTextBand(span);
          return (
            <View key={i} style={styles.seqRow}>
              <Band left={text.left} right={text.right}>
                <View style={[styles.seqLabel, { backgroundColor: c.surface }, span.self && { borderWidth: 1, borderColor: c.borderStrong }]}>
                  <Inline text={m.label ?? ''} variant={size.note} color={c.text} style={[styles.center, styles.bold]} />
                </View>
              </Band>
              {!span.self && (
                <Band left={span.left} right={span.right}>
                  <HArrow toRight={span.toRight} dashed={m.reply} color={color} />
                </Band>
              )}
              {m.note ? (
                <Band left={text.left} right={text.right}>
                  <View style={[styles.seqLabel, { backgroundColor: c.surface }]}>
                    <Inline text={m.note} variant="small" color={c.textTertiary} style={styles.center} />
                  </View>
                </Band>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function LayersView({ d, size }: { d: LayersDiagram; size: Sizes }) {
  const c = useColors();
  const hasLabels = d.rows.some((r) => r.label);
  return (
    <View style={{ gap: 6 }}>
      {d.columns && (
        <View style={styles.row}>
          {hasLabels && <View style={styles.layerLabel} />}
          {d.columns.map((col, i) => (
            <Inline key={i} text={col} variant="small" color={c.textSecondary} style={[{ flex: 1 }, styles.center, styles.bold]} />
          ))}
        </View>
      )}
      {d.rows.map((r, i) => (
        <View key={i} style={[styles.row, { alignItems: 'stretch' }]}>
          {hasLabels && (
            <View style={[styles.layerLabel, { justifyContent: 'center' }]}>
              <Inline text={r.label ?? ''} variant="small" color={c.textSecondary} style={styles.bold} />
            </View>
          )}
          {r.items.map((b, k) => (
            <Box key={k} box={b} size={size} style={{ flex: b.span ?? 1, justifyContent: 'center' }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** 트리 두 층 사이 연결선 — 부모 가운데 → 가로선 → 자식 가운데 */
function TreeConnector({ links, color }: { links: ReturnType<typeof treeLinks>; color: string }) {
  const pct = (v: number) => `${v * 100}%` as const;
  return (
    <View style={{ height: 18 }}>
      {links.map((l, i) => {
        const min = Math.min(...l.children);
        const max = Math.max(...l.children);
        return (
          <Fragment key={i}>
            <View style={[styles.vLine, { left: pct(l.parent), top: 0, height: 9, backgroundColor: color }]} />
            {max > min && <View style={[styles.hLine, { left: pct(min), width: pct(max - min), top: 8, backgroundColor: color }]} />}
            {l.children.map((x, k) => (
              <View key={k} style={[styles.vLine, { left: pct(x), top: 9, height: 9, backgroundColor: color }]} />
            ))}
          </Fragment>
        );
      })}
    </View>
  );
}

function TreeView({ d, size }: { d: TreeDiagram; size: Sizes }) {
  const c = useColors();
  const depth = treeDepth(d.root);
  const leaves = countLeaves(d.root);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
      {/* 잎 4개까지는 휴대폰 폭(약 300px)에 들어가고, 더 많으면 가로로 밀어 본다 */}
      <View style={{ flex: 1, minWidth: leaves * 74 }}>
        {Array.from({ length: depth }, (_, dep) => (
          <Fragment key={dep}>
            {dep > 0 && <TreeConnector links={treeLinks(d.root, dep - 1)} color={c.textTertiary} />}
            <View style={{ flexDirection: 'row' }}>
              {treeRow(d.root, dep).map((cell, i) => (
                <View key={i} style={{ flex: cell.flex, paddingHorizontal: 2, alignItems: 'center' }}>
                  {cell.node && <Box box={cell.node} size={size} style={styles.treeBox} />}
                </View>
              ))}
            </View>
          </Fragment>
        ))}
      </View>
    </ScrollView>
  );
}

function TimelineView({ d, size }: { d: TimelineDiagram; size: Sizes }) {
  const c = useColors();
  const ticks = timelineTicks(d);
  const pct = (t: number) => `${timelinePos(d, t) * 100}%` as const;
  const width = (b: { start: number; end: number }) => `${(timelinePos(d, b.end) - timelinePos(d, b.start)) * 100}%` as const;
  return (
    <View style={{ gap: 4 }}>
      <View style={styles.row}>
        <View style={styles.laneLabel}>{d.unit ? <Text variant="small" color="textTertiary">{`단위: ${d.unit}`}</Text> : null}</View>
        <View style={styles.axis}>
          {ticks.map((t) => (
            <Text key={t} variant="small" color="textTertiary" align="center" style={[styles.tick, { left: pct(t) }]}>
              {String(t)}
            </Text>
          ))}
        </View>
      </View>
      <View style={styles.row}>
        <View style={{ width: styles.laneLabel.width, gap: 6 }}>
          {d.lanes.map((l, i) => (
            <View key={i} style={styles.laneHead}>
              <Inline text={l.label} variant="small" color={c.textSecondary} style={styles.bold} />
            </View>
          ))}
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          {d.lanes.map((l, i) => (
            <View key={i} style={[styles.track, { backgroundColor: c.surfaceAlt }]}>
              {l.bars.map((b, k) => {
                const t = toneColors(c, b.tone ?? 'primary');
                return (
                  <View key={k} style={[styles.bar, { left: pct(b.start), width: width(b), backgroundColor: t.bg, borderColor: t.border }]}>
                    {b.label ? <Inline text={b.label} variant="small" color={t.text} numberOfLines={1} style={[styles.center, styles.bold]} /> : null}
                  </View>
                );
              })}
            </View>
          ))}
          {d.marks?.map((m, i) => (
            <View key={i} pointerEvents="none" style={[styles.mark, { left: pct(m.at) }]}>
              <Svg width={2} height="100%">
                <Line x1="1" y1="0" x2="1" y2="100%" stroke={c.danger} strokeWidth={1.5} strokeDasharray="3 3" />
              </Svg>
            </View>
          ))}
        </View>
      </View>
      {d.marks?.length ? (
        <View style={styles.row}>
          <View style={styles.laneLabel} />
          <View style={styles.axis}>
            {d.marks.map((m, i) => (
              <Inline key={i} text={m.label} variant="small" color={c.danger} style={[styles.markLabel, { left: pct(m.at) }]} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** ```diagram 블록 하나 — 제목 · 그림 · 설명. 화면 낭독기에는 describeDiagram 의 글이 읽힌다 */
export function DiagramView({ diagram, variant = 'callout' }: { diagram: Diagram; variant?: TypographyVariant }) {
  const c = useColors();
  const size: Sizes = variant === 'body' ? { label: 'callout', note: 'subhead' } : { label: 'subhead', note: 'caption' };
  const label = useMemo(() => describeDiagram(diagram), [diagram]);
  return (
    <View style={[styles.frame, { backgroundColor: c.surface, borderColor: c.border }]} accessible accessibilityRole="image" accessibilityLabel={label}>
      {diagram.title ? (
        <View style={styles.titleRow}>
          <Ionicons name="git-network-outline" size={14} color={c.cs} />
          <Inline text={diagram.title} variant="captionStrong" color={c.cs} style={{ flex: 1 }} />
        </View>
      ) : null}
      {diagram.type === 'flow' && <FlowView d={diagram} size={size} />}
      {diagram.type === 'sequence' && <SequenceView d={diagram} size={size} />}
      {diagram.type === 'layers' && <LayersView d={diagram} size={size} />}
      {diagram.type === 'tree' && <TreeView d={diagram} size={size} />}
      {diagram.type === 'timeline' && <TimelineView d={diagram} size={size} />}
      <Inline text={diagram.caption} variant="caption" color={c.textSecondary} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  row: { flexDirection: 'row', gap: 6 },
  center: { textAlign: 'center' },
  bold: { fontWeight: '600' },
  box: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 7, gap: 2 },
  boxLabel: { textAlign: 'center', fontWeight: '600' },
  downArrow: { flexDirection: 'row', alignItems: 'center', minHeight: 26 },
  hArrow: { flexDirection: 'row', alignItems: 'center' },
  lifeline: { position: 'absolute', top: 0, bottom: 0, width: 1.5, marginLeft: -0.75 },
  seqRow: { marginVertical: 5 },
  seqLabel: { alignSelf: 'center', paddingHorizontal: 4, borderRadius: 4 },
  seqNote: { marginVertical: 5, marginHorizontal: 4, padding: 6, borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.sm },
  layerLabel: { width: 64 },
  vLine: { position: 'absolute', width: 1.5, marginLeft: -0.75 },
  hLine: { position: 'absolute', height: 1.5 },
  treeBox: { width: '100%', maxWidth: 168 },
  laneLabel: { width: 56 },
  laneHead: { height: 28, justifyContent: 'center' },
  axis: { flex: 1, height: 16 },
  tick: { position: 'absolute', width: 40, marginLeft: -20 },
  track: { height: 28, borderRadius: 4 },
  bar: { position: 'absolute', top: 2, bottom: 2, borderWidth: 1, borderRadius: 4, justifyContent: 'center', paddingHorizontal: 2, overflow: 'hidden' },
  mark: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1 },
  markLabel: { position: 'absolute', width: 72, marginLeft: -36, textAlign: 'center' },
});

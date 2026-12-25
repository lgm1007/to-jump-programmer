import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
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
  walkAnchorRow,
  walkLevels,
  walkStepFor,
  type Diagram,
  type DiagramBox,
  type DiagramTone,
  type FlowDiagram,
  type LayersDiagram,
  type SequenceDiagram,
  type TimelineDiagram,
  type TreeDiagram,
  type WalkLevel,
} from '@/lib/diagram';
import { haptic } from '@/lib/haptics';
import { useColors } from '@/theme/theme-provider';
import { radius, spacing, type TypographyVariant } from '@/theme/tokens';

import { Inline } from './inline-text';
import { Text } from './ui/text';

/*
 * 다이어그램 문법(lib/diagram.ts)을 그린다 — 상자는 View(글자 자동 줄바꿈), 선 · 화살표만 SVG · 아이콘. 위치는 모두 퍼센트.
 * walk(따라가기)가 있으면 한 단계씩 눌러 가며 본다: 지금 단계의 조각은 테두리로 강조하고 나머지는 흐리게,
 * 설명 말풍선은 그 조각 바로 아래(flow · sequence · layers) 또는 그림 아래(tree · timeline)에 둔다.
 */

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

/** 따라가기 상태 — 그림의 조각(lib/diagram.ts 의 walkLeaves 번호)마다 강조 수준을 알려 주고, 누르면 그 단계로 간다 */
interface Walk {
  /** 지금 단계 (null = 전체 보기) */
  step: number | null;
  levels: Record<string, WalkLevel> | null;
  /** 이 조각을 가리키는 단계가 있는지 (있으면 누를 수 있다) */
  has: (leaf: string) => boolean;
  pick: (leaf: string) => void;
  /** 지금 단계 설명 말풍선과 그것을 둘 줄 (flow 단계 · sequence 메시지 · layers 행, 0부터) */
  bubble: ReactNode;
  anchor: number;
}

const LEVEL_OPACITY: Record<WalkLevel, number> = { focus: 1, seen: 0.72, rest: 0.45, ahead: 0.28 };

/** 조각 하나의 강조 스타일 — 따라가기 중이 아니면 그대로 */
function levelStyle(level: WalkLevel | undefined, ring: string): ViewStyle | null {
  if (!level) return null;
  return level === 'focus' ? { borderColor: ring, boxShadow: `0 0 0 2px ${ring}` } : { opacity: LEVEL_OPACITY[level] };
}

/** 여러 조각이 모인 줄의 수준 — 하나라도 지금 단계면 focus */
function rowLevel(walk: Walk | undefined, leaves: string[]): WalkLevel | undefined {
  if (!walk?.levels) return undefined;
  const order: WalkLevel[] = ['focus', 'seen', 'rest', 'ahead'];
  return order.find((l) => leaves.some((leaf) => walk.levels?.[leaf] === l));
}

/** 따라가기가 가리키는 조각이면 누를 수 있게 감싼다 */
function Leaf({ walk, leaf, label, style, children }: { walk?: Walk; leaf?: string; label: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  if (!walk || !leaf || !walk.has(leaf)) return <View style={style}>{children}</View>;
  return (
    <Pressable
      onPress={() => walk.pick(leaf)}
      accessibilityRole="button"
      accessibilityLabel={`${label} — 이 단계 설명 보기`}
      accessibilityState={{ selected: walk.levels?.[leaf] === 'focus' }}
      style={style}>
      {children}
    </Pressable>
  );
}

function Box({ box, size, style, walk, leaf }: { box: DiagramBox; size: Sizes; style?: StyleProp<ViewStyle>; walk?: Walk; leaf?: string }) {
  const c = useColors();
  const t = toneColors(c, box.tone);
  return (
    <Leaf
      walk={walk}
      leaf={leaf}
      label={box.label}
      style={[styles.box, { backgroundColor: t.bg, borderColor: t.border }, style, levelStyle(leaf ? walk?.levels?.[leaf] : undefined, c.cs)]}>
      <Inline text={box.label} variant={size.label} color={t.text} style={styles.boxLabel} />
      {box.note ? <Inline text={box.note} variant={size.note} color={c.textSecondary} style={styles.center} /> : null}
    </Leaf>
  );
}

/** 위에서 아래로 내려가는 화살표 (옆에 짧은 글) */
function DownArrow({ label, size, level }: { label?: string; size: Sizes; level?: WalkLevel }) {
  const c = useColors();
  return (
    <View style={[styles.downArrow, level && level !== 'focus' ? { opacity: LEVEL_OPACITY[level] } : null]}>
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

function FlowView({ d, size, walk }: { d: FlowDiagram; size: Sizes; walk?: Walk }) {
  const c = useColors();
  return (
    <View>
      {d.steps.map((s, i) => {
        const leaves = s.items?.length ? s.items.map((_, k) => `${i + 1}.${k + 1}`) : [`${i + 1}`];
        return (
          <Fragment key={i}>
            {i > 0 && <DownArrow label={s.arrow} size={size} level={rowLevel(walk, leaves)} />}
            {s.items?.length ? (
              <View style={{ gap: 6 }}>
                {s.label ? <Inline text={s.label} variant={size.note} color={c.textSecondary} style={[styles.center, styles.bold]} /> : null}
                <View style={styles.row}>
                  {s.items.map((b, k) => (
                    <Box key={k} box={b} size={size} style={{ flex: 1 }} walk={walk} leaf={leaves[k]} />
                  ))}
                </View>
              </View>
            ) : (
              <Box box={{ label: s.label ?? '', note: s.note, tone: s.tone }} size={size} walk={walk} leaf={leaves[0]} />
            )}
            {walk?.anchor === i ? walk.bubble : null}
          </Fragment>
        );
      })}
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

function SequenceView({ d, size, walk }: { d: SequenceDiagram; size: Sizes; walk?: Walk }) {
  const c = useColors();
  const n = d.actors.length;
  // 따라가기 중에는 지금 단계의 메시지를 주고받는 참여자만 또렷하게 둔다
  const active = walk?.levels
    ? new Set(d.messages.flatMap((m, i) => (walk.levels?.[`${i + 1}`] === 'focus' ? [m.from, m.to] : [])))
    : null;
  return (
    <View>
      <View style={styles.row}>
        {d.actors.map((a) => (
          // 참여자가 4명이면 칸이 좁아 이름이 글자 단위로 접히므로 글자 · 여백을 줄인다
          <Box
            key={a}
            box={{ label: a, tone: 'primary' }}
            size={n >= 4 ? { label: size.note, note: size.note } : size}
            style={[{ flex: 1 }, n >= 4 && { paddingHorizontal: 3 }, active && active.size > 0 && !active.has(a) && { opacity: LEVEL_OPACITY.rest }]}
          />
        ))}
      </View>
      <View style={{ paddingVertical: 4 }}>
        {d.actors.map((a, i) => (
          <View key={a} style={[styles.lifeline, { left: `${((i + 0.5) / n) * 100}%`, backgroundColor: c.border }]} />
        ))}
        {d.messages.map((m, i) => {
          const leaf = `${i + 1}`;
          const level = walk?.levels?.[leaf];
          const bubble = walk?.anchor === i ? walk.bubble : null;
          if (m.from === undefined && m.to === undefined) {
            return (
              <Fragment key={i}>
                <Leaf
                  walk={walk}
                  leaf={leaf}
                  label={m.note ?? ''}
                  style={[styles.seqNote, { borderColor: c.borderStrong, backgroundColor: c.surface }, levelStyle(level, c.cs)]}>
                  <Inline text={m.note ?? ''} variant={size.note} color={c.textSecondary} style={styles.center} />
                </Leaf>
                {bubble}
              </Fragment>
            );
          }
          const span = sequenceSpan(d, m);
          const color = m.reply ? c.textTertiary : c.cs;
          // 글은 화살표 폭에 갇히지 않게, 화살표 가운데를 기준으로 화면 안에서 쓸 수 있는 만큼 넓힌다
          const text = sequenceTextBand(span);
          const focused = level === 'focus';
          return (
            <Fragment key={i}>
            <Leaf
              walk={walk}
              leaf={leaf}
              label={`${m.from} → ${m.to}: ${m.label ?? ''}`}
              style={[styles.seqRow, level && !focused ? { opacity: LEVEL_OPACITY[level] } : null]}>
              <Band left={text.left} right={text.right}>
                <View
                  style={[
                    styles.seqLabel,
                    { backgroundColor: focused ? c.csSoft : c.surface },
                    span.self && { borderWidth: 1, borderColor: c.borderStrong },
                    focused && { borderWidth: 1, borderColor: c.cs },
                  ]}>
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
            </Leaf>
            {bubble}
            </Fragment>
          );
        })}
      </View>
    </View>
  );
}

function LayersView({ d, size, walk }: { d: LayersDiagram; size: Sizes; walk?: Walk }) {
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
        <Fragment key={i}>
          <View style={[styles.row, { alignItems: 'stretch' }]}>
            {hasLabels && (
              <View style={[styles.layerLabel, { justifyContent: 'center' }]}>
                <Inline text={r.label ?? ''} variant="small" color={c.textSecondary} style={styles.bold} />
              </View>
            )}
            {r.items.map((b, k) => (
              <Box key={k} box={b} size={size} style={{ flex: b.span ?? 1, justifyContent: 'center' }} walk={walk} leaf={`${i + 1}.${k + 1}`} />
            ))}
          </View>
          {walk?.anchor === i ? walk.bubble : null}
        </Fragment>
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

function TreeView({ d, size, walk }: { d: TreeDiagram; size: Sizes; walk?: Walk }) {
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
                  {cell.node && <Box box={cell.node} size={size} style={styles.treeBox} walk={walk} leaf={cell.path ?? undefined} />}
                </View>
              ))}
            </View>
          </Fragment>
        ))}
      </View>
    </ScrollView>
  );
}

function TimelineView({ d, size, walk }: { d: TimelineDiagram; size: Sizes; walk?: Walk }) {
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
                const leaf = `${i + 1}.${k + 1}`;
                return (
                  <Leaf
                    key={k}
                    walk={walk}
                    leaf={leaf}
                    label={`${l.label} ${b.label ?? ''} ${b.start}~${b.end}${d.unit ?? ''}`}
                    style={[
                      styles.bar,
                      { left: pct(b.start), width: width(b), backgroundColor: t.bg, borderColor: t.border },
                      levelStyle(walk?.levels?.[leaf], c.cs),
                    ]}>
                    {b.label ? <Inline text={b.label} variant="small" color={t.text} numberOfLines={1} style={[styles.center, styles.bold]} /> : null}
                  </Leaf>
                );
              })}
            </View>
          ))}
          {d.marks?.map((m, i) => (
            <View key={i} pointerEvents="none" style={[styles.mark, { left: pct(m.at) }, markOpacity(walk, i)]}>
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
              <Inline key={i} text={m.label} variant="small" color={c.danger} style={[styles.markLabel, { left: pct(m.at) }, markOpacity(walk, i)]} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** 타임라인 표시선의 강조 — 지금 단계가 아니면 흐리게 */
function markOpacity(walk: Walk | undefined, i: number): { opacity: number } | null {
  const level = walk?.levels?.[`m${i + 1}`];
  return level && level !== 'focus' ? { opacity: LEVEL_OPACITY[level] } : null;
}

/** 따라가기 말풍선 — 지금 단계 설명과 이전 · 다음 */
function WalkBubble({ text, step, total, onStep, onClose, variant }: { text: string; step: number; total: number; onStep: (i: number) => void; onClose: () => void; variant: TypographyVariant }) {
  const c = useColors();
  const last = step >= total - 1;
  return (
    <View style={[styles.bubble, { backgroundColor: c.csSoft, borderColor: c.cs }]}>
      <View style={styles.bubbleHead}>
        <View style={[styles.stepBadge, { backgroundColor: c.cs }]}>
          <Text variant="small" tint="#FFFFFF" weight="700">
            {step + 1}
          </Text>
        </View>
        <Inline text={text} variant={variant} color={c.text} style={{ flex: 1 }} />
      </View>
      <View style={styles.bubbleNav}>
        <NavButton label="이전" icon="chevron-back" disabled={step === 0} onPress={() => onStep(step - 1)} />
        <Text variant="small" color="textTertiary">{`${step + 1} / ${total}`}</Text>
        {last ? <NavButton label="전체 보기" onPress={onClose} /> : <NavButton label="다음" iconRight="chevron-forward" strong onPress={() => onStep(step + 1)} />}
      </View>
    </View>
  );
}

function NavButton({
  label,
  icon,
  iconRight,
  strong,
  disabled,
  onPress,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  iconRight?: keyof typeof Ionicons.glyphMap;
  strong?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const fg = strong ? '#FFFFFF' : c.cs;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.navButton, strong && { backgroundColor: c.cs }, (pressed || disabled) && { opacity: disabled ? 0.35 : 0.7 }]}>
      {icon ? <Ionicons name={icon} size={14} color={fg} /> : null}
      <Text variant="captionStrong" tint={fg}>
        {label}
      </Text>
      {iconRight ? <Ionicons name={iconRight} size={14} color={fg} /> : null}
    </Pressable>
  );
}

/**
 * ```diagram 블록 하나 — 제목 · 그림 · 설명. 화면 낭독기에는 describeDiagram 의 글이 읽힌다.
 * walk 가 있으면 '단계별로 따라가기'로 한 단계씩 강조하며 설명을 보여 준다 (그림의 조각을 직접 눌러도 그 단계로 간다)
 */
export function DiagramView({ diagram, variant = 'callout' }: { diagram: Diagram; variant?: TypographyVariant }) {
  const c = useColors();
  const size: Sizes = variant === 'body' ? { label: 'callout', note: 'subhead' } : { label: 'subhead', note: 'caption' };
  const label = useMemo(() => describeDiagram(diagram), [diagram]);
  const steps = diagram.walk ?? [];
  const [step, setStep] = useState<number | null>(null);
  const levels = useMemo(() => (step === null ? null : walkLevels(diagram, step)), [diagram, step]);
  const go = (i: number | null) => {
    haptic('selection');
    setStep(i);
  };

  let walk: Walk | undefined;
  let below: ReactNode = null;
  if (steps.length) {
    const bubble =
      step === null ? null : (
        <WalkBubble text={steps[step].text} step={step} total={steps.length} onStep={go} onClose={() => go(null)} variant={size.label} />
      );
    // 줄이 위아래로 쌓이는 그림은 말풍선을 그 줄 바로 아래에, 트리 · 타임라인은 그림 아래에 둔다
    const inline = diagram.type === 'flow' || diagram.type === 'sequence' || diagram.type === 'layers';
    walk = {
      step,
      levels,
      has: (leaf) => walkStepFor(diagram, leaf) >= 0,
      pick: (leaf) => {
        const i = walkStepFor(diagram, leaf, step);
        if (i >= 0) go(i);
      },
      bubble: inline ? bubble : null,
      anchor: inline && step !== null ? walkAnchorRow(diagram, step) : -1,
    };
    if (!inline) below = bubble;
  }

  return (
    <View
      style={[styles.frame, { backgroundColor: c.surface, borderColor: c.border }]}
      // 따라가기가 있으면 안의 버튼 · 상자를 하나씩 읽을 수 있어야 하므로 그림 하나로 묶지 않는다
      {...(steps.length ? { accessibilityLabel: label } : { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel: label })}>
      {diagram.title ? (
        <View style={styles.titleRow}>
          <Ionicons name="git-network-outline" size={14} color={c.cs} />
          <Inline text={diagram.title} variant="captionStrong" color={c.cs} style={{ flex: 1 }} />
        </View>
      ) : null}
      {steps.length ? (
        step === null ? (
          <Pressable
            onPress={() => go(0)}
            accessibilityRole="button"
            accessibilityLabel={`단계별로 따라가기, ${steps.length}단계`}
            style={({ pressed }) => [styles.walkStart, { backgroundColor: c.csSoft }, pressed && { opacity: 0.7 }]}>
            <Ionicons name="play" size={13} color={c.cs} />
            <Text variant="captionStrong" tint={c.cs} style={{ flex: 1 }}>
              단계별로 따라가기
            </Text>
            <Text variant="small" tint={c.cs}>{`${steps.length}단계 · 그림을 눌러도 돼요`}</Text>
          </Pressable>
        ) : (
          <View style={styles.walkBar}>
            <View style={styles.dots}>
              {steps.map((_, i) => (
                <Pressable
                  key={i}
                  onPress={() => go(i)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`${i + 1}단계`}
                  accessibilityState={{ selected: i === step }}
                  style={[styles.dot, { backgroundColor: i === step ? c.cs : i < step ? c.csSoft : c.surfaceAlt, borderColor: i <= step ? c.cs : c.borderStrong }]}>
                  <Text variant="small" tint={i === step ? '#FFFFFF' : i < step ? c.cs : c.textTertiary} weight="700">
                    {i + 1}
                  </Text>
                </Pressable>
              ))}
            </View>
            <NavButton label="전체 보기" onPress={() => go(null)} />
          </View>
        )
      ) : null}
      {diagram.type === 'flow' && <FlowView d={diagram} size={size} walk={walk} />}
      {diagram.type === 'sequence' && <SequenceView d={diagram} size={size} walk={walk} />}
      {diagram.type === 'layers' && <LayersView d={diagram} size={size} walk={walk} />}
      {diagram.type === 'tree' && <TreeView d={diagram} size={size} walk={walk} />}
      {diagram.type === 'timeline' && <TimelineView d={diagram} size={size} walk={walk} />}
      {below}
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
  walkStart: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.sm },
  walkBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dots: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bubble: { marginVertical: 8, padding: 10, gap: 8, borderWidth: 1, borderRadius: radius.sm },
  bubbleHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  stepBadge: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  bubbleNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navButton: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
});

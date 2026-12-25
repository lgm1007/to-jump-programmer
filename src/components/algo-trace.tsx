import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Line, Polygon } from 'react-native-svg';

import type {
  AlgoTrace,
  Param,
  SolveLanguage,
  TraceArrayView,
  TraceGraphView,
  TraceGridView,
  TraceTone,
  TraceVarsView,
  TraceView,
} from '@/content/types';
import { formatValue } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { LANGUAGE_LABEL } from '@/lib/highlight';
import { codeExcerpt, maxPointerStack, pointersAt, resolveTraceViews, toneOf, traceLines, usesEndSlot } from '@/lib/trace';
import { useColors } from '@/theme/theme-provider';
import { fonts, radius, spacing, type Colors } from '@/theme/tokens';

import { CodeBlock } from './code-block';
import { Inline } from './inline-text';
import { Card } from './ui/card';
import { ProgressBar } from './ui/progress';
import { Text } from './ui/text';

/*
 * 알고리즘 동작 따라가기 — 작은 입력 하나로 코드가 한 단계씩 실행되는 모습을 그린다 (lib/trace.ts, content/types.ts 의 AlgoTrace).
 * 이전 · 다음 버튼은 맨 위에 고정하고, 그 아래에 설명 → 그림(자료구조 상태) → 지금 실행 중인 코드 줄을 둔다.
 * 단계를 넘겨도 버튼 · 설명 · 그림이 제자리에 있게 높이를 잡는다(설명 상자는 가장 긴 글 높이, 포인터 자리 · '끝 다음 칸'은 미리 잡아 둠).
 */

function toneColors(c: Colors, tone: TraceTone = 'default') {
  switch (tone) {
    case 'primary':
      return { bg: c.algoSoft, border: c.algo, text: c.text };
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

function ViewLabel({ label }: { label?: string }) {
  if (!label) return null;
  return (
    <Text variant="small" color="textTertiary" weight="700" style={styles.mono}>
      {label}
    </Text>
  );
}

function ArrayView({ view, stack, endSlot }: { view: TraceArrayView; stack: number; endSlot: boolean }) {
  const c = useColors();
  const tones = toneOf(view.mark);
  const pointers = pointersAt(view);
  const n = view.values.length;
  const showKeys = view.keys ? view.keys.length > 0 : true;
  const columns = n + (endSlot ? 1 : 0);
  return (
    <View style={styles.view}>
      <ViewLabel label={view.label} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.cells}>
          {columns === 0 && (
            <View style={[styles.cell, styles.dashed, { borderColor: c.border, paddingHorizontal: 10 }]}>
              <Text variant="small" color="textTertiary">
                비어 있음
              </Text>
            </View>
          )}
          {Array.from({ length: columns }, (_, i) => {
            const end = i >= n;
            const t = toneColors(c, end ? 'muted' : tones[i]);
            return (
              <View key={i} style={styles.column}>
                <View style={[styles.cell, { backgroundColor: t.bg, borderColor: t.border }, end && styles.dashed]}>
                  <Text variant="subhead" tint={t.text} weight="600" style={styles.mono}>
                    {end ? '' : String(view.values[i])}
                  </Text>
                </View>
                {showKeys && (
                  <Text variant="small" color="textTertiary" style={styles.mono}>
                    {end ? (view.keys ? '' : String(n)) : String(view.keys?.[i] ?? i)}
                  </Text>
                )}
                {stack > 0 && (
                  <View style={{ height: 9 + stack * 15, alignItems: 'center' }}>
                    {pointers[i]?.length ? <Ionicons name="caret-up" size={9} color={c.algo} style={{ height: 9 }} /> : null}
                    {pointers[i]?.map((name) => (
                      <Text key={name} variant="small" tint={c.algo} weight="700" style={[styles.mono, styles.pointer]}>
                        {name}
                      </Text>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

function GridView({ view }: { view: TraceGridView }) {
  const c = useColors();
  const tones = toneOf(view.mark, (t) => `${t[0]},${t[1]}`);
  return (
    <View style={styles.view}>
      <ViewLabel label={view.label} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ gap: 3 }}>
          {view.colLabels && (
            <View style={styles.gridRow}>
              {view.rowLabels && <View style={styles.rowLabel} />}
              {view.colLabels.map((l, k) => (
                <Text key={k} variant="small" color="textTertiary" align="center" style={[styles.gridHead, styles.mono]}>
                  {String(l)}
                </Text>
              ))}
            </View>
          )}
          {view.rows.map((row, i) => (
            <View key={i} style={styles.gridRow}>
              {view.rowLabels && (
                <Text variant="small" color="textTertiary" align="right" style={[styles.rowLabel, styles.mono]} numberOfLines={1}>
                  {String(view.rowLabels[i])}
                </Text>
              )}
              {row.map((value, k) => {
                const t = toneColors(c, tones[`${i},${k}`]);
                return (
                  <View key={k} style={[styles.gridCell, { backgroundColor: t.bg, borderColor: t.border }]}>
                    <Text variant="caption" tint={t.text} weight="600" style={styles.mono}>
                      {String(value)}
                    </Text>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const NODE = 30;
const ROW_HEIGHT = 56;

function GraphView({ view }: { view: TraceGraphView }) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const tones = toneOf(view.mark);
  const edgeTones = toneOf(view.edgeMark);
  const cols = Math.max(...view.nodes.map((n) => n.x)) + 1;
  const rows = Math.max(...view.nodes.map((n) => n.y)) + 1;
  const height = (rows - 1) * ROW_HEIGHT + NODE + 22;
  const pos = (id: string) => {
    const n = view.nodes.find((x) => x.id === id);
    return n ? { x: ((n.x + 0.5) / cols) * width, y: n.y * ROW_HEIGHT + NODE / 2 + 2 } : { x: 0, y: 0 };
  };
  const edgeTone = (from: string, to: string) => edgeTones[`${from}-${to}`] ?? (view.directed ? undefined : edgeTones[`${to}-${from}`]);
  return (
    <View style={styles.view}>
      <ViewLabel label={view.label} />
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <>
            <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
              {view.edges.map((e, i) => {
                const a = pos(e.from);
                const b = pos(e.to);
                const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
                const ux = (b.x - a.x) / len;
                const uy = (b.y - a.y) / len;
                const r = NODE / 2 + 2;
                const x1 = a.x + ux * r;
                const y1 = a.y + uy * r;
                const x2 = b.x - ux * r;
                const y2 = b.y - uy * r;
                const tone = edgeTone(e.from, e.to);
                const color = tone ? toneColors(c, tone).border : c.borderStrong;
                const head = 7;
                return (
                  <Svg key={i}>
                    <Line x1={x1} y1={y1} x2={view.directed ? x2 - ux * head : x2} y2={view.directed ? y2 - uy * head : y2} stroke={color} strokeWidth={tone && tone !== 'muted' ? 2.4 : 1.4} strokeDasharray={tone === 'muted' ? '4 3' : undefined} />
                    {view.directed && (
                      <Polygon
                        points={`${x2},${y2} ${x2 - ux * head - uy * 4},${y2 - uy * head + ux * 4} ${x2 - ux * head + uy * 4},${y2 - uy * head - ux * 4}`}
                        fill={color}
                      />
                    )}
                  </Svg>
                );
              })}
            </Svg>
            {view.edges.map((e, i) => {
              if (e.label === undefined) return null;
              const a = pos(e.from);
              const b = pos(e.to);
              const tone = edgeTone(e.from, e.to);
              return (
                <View key={i} pointerEvents="none" style={[styles.edgeLabel, { left: (a.x + b.x) / 2 - 14, top: (a.y + b.y) / 2 - 9, backgroundColor: c.surface }]}>
                  <Text variant="small" tint={tone && tone !== 'muted' ? toneColors(c, tone).border : c.textSecondary} weight="700" align="center" style={styles.mono}>
                    {String(e.label)}
                  </Text>
                </View>
              );
            })}
            {view.nodes.map((n) => {
              const p = pos(n.id);
              const t = toneColors(c, tones[n.id]);
              const note = view.notes?.[n.id];
              return (
                <View key={n.id} pointerEvents="none" style={[styles.nodeWrap, { left: p.x - 30, top: p.y - NODE / 2 }]}>
                  <View style={[styles.node, { backgroundColor: tones[n.id] && tones[n.id] !== 'muted' ? t.bg : c.surface, borderColor: t.border }]}>
                    <Text variant="caption" tint={t.text} weight="700" style={styles.mono}>
                      {n.label ?? n.id}
                    </Text>
                  </View>
                  {note !== undefined && (
                    <Text
                      variant="small"
                      tint={tones[n.id] && tones[n.id] !== 'muted' ? t.border : c.textSecondary}
                      weight="700"
                      // 아래로 내려가는 간선이 값 위를 지나가도 읽히게 바탕을 깐다
                      style={[styles.mono, styles.note, { backgroundColor: c.surface }]}
                      numberOfLines={1}>
                      {String(note)}
                    </Text>
                  )}
                </View>
              );
            })}
          </>
        )}
      </View>
    </View>
  );
}

function VarsView({ view }: { view: TraceVarsView }) {
  const c = useColors();
  const tones = toneOf(view.mark);
  return (
    <View style={styles.view}>
      <ViewLabel label={view.label} />
      <View style={styles.vars}>
        {Object.entries(view.values).map(([name, value]) => {
          const t = toneColors(c, tones[name]);
          return (
            <View key={name} style={[styles.var, { backgroundColor: t.bg, borderColor: t.border }]}>
              <Text variant="small" color="textTertiary" style={styles.mono}>
                {name}
              </Text>
              <Text variant="caption" tint={t.text} weight="700" style={styles.mono}>
                {String(value)}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function TraceViews({ trace, step }: { trace: AlgoTrace; step: number }) {
  const views = useMemo(() => resolveTraceViews(trace, step), [trace, step]);
  // 단계가 바뀌어도 그림이 위아래로 움직이지 않게, 배열마다 포인터 줄 수 · 끝 칸 여부를 전체 단계 기준으로 잡는다
  const layout = useMemo(
    () => Object.fromEntries(trace.views.map((v) => [v.id, { stack: maxPointerStack(trace, v.id), endSlot: usesEndSlot(trace, v.id) }])),
    [trace],
  );
  return (
    <View style={{ gap: spacing.md }}>
      {views.map((v: TraceView) => {
        switch (v.type) {
          case 'array':
            return <ArrayView key={v.id} view={v} stack={layout[v.id].stack} endSlot={layout[v.id].endSlot} />;
          case 'grid':
            return <GridView key={v.id} view={v} />;
          case 'graph':
            return <GraphView key={v.id} view={v} />;
          case 'vars':
            return <VarsView key={v.id} view={v} />;
        }
      })}
    </View>
  );
}

function StepButton({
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
  const fg = strong ? '#FFFFFF' : c.algo;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.stepButton,
        { backgroundColor: strong ? c.algo : c.algoSoft },
        (pressed || disabled) && { opacity: disabled ? 0.35 : 0.7 },
      ]}>
      {icon ? <Ionicons name={icon} size={15} color={fg} /> : null}
      <Text variant="captionStrong" tint={fg}>
        {label}
      </Text>
      {iconRight ? <Ionicons name={iconRight} size={15} color={fg} /> : null}
    </Pressable>
  );
}

/** [9, 10, 11, 14] → "9-11, 14" */
function lineRange(lines: number[]): string {
  const sorted = [...new Set(lines)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(i === j ? `${sorted[i]}` : `${sorted[i]}-${sorted[j]}`);
    i = j;
  }
  return parts.join(', ');
}

export function AlgoTracePlayer({
  trace,
  code,
  language,
  params,
  step,
  onStep,
}: {
  trace: AlgoTrace;
  /** 지금 고른 언어의 코드 */
  code: string;
  language: SolveLanguage;
  /** 예제 문제의 파라미터 (입력을 이름과 함께 보여 준다) */
  params: Param[];
  step: number;
  onStep: (step: number) => void;
}) {
  const c = useColors();
  const total = trace.steps.length;
  const lines = traceLines(trace, step, language);
  const excerpt = useMemo(() => codeExcerpt(code, lines), [code, lines]);
  const last = step >= total - 1;
  const go = (i: number) => {
    haptic('selection');
    onStep(i);
  };
  const input = params.map((p, i) => `${p.name} = ${formatValue(trace.input[i], 80)}`).join(', ');

  return (
    <Card style={{ gap: spacing.md }}>
      <View style={{ gap: 4 }}>
        <View style={styles.head}>
          <Ionicons name="footsteps" size={15} color={c.algo} />
          <Text variant="captionStrong" tint={c.algo} style={{ flex: 1 }}>
            동작 따라가기
          </Text>
          <Text variant="small" color="textTertiary">
            예시 입력을 한 단계씩 실행해 봐요
          </Text>
        </View>
        <Text variant="small" color="textSecondary" style={styles.mono} selectable>
          {`${input}  →  ${formatValue(trace.output, 60)}`}
        </Text>
      </View>

      <View style={{ gap: 6 }}>
        <View style={styles.controls}>
          <StepButton label="이전" icon="chevron-back" disabled={step === 0} onPress={() => go(step - 1)} />
          <Text variant="captionStrong" color="textSecondary" accessibilityLabel={`${total}단계 중 ${step + 1}단계`}>
            {`${step + 1} / ${total}`}
          </Text>
          {last ? (
            <StepButton label="처음부터" icon="refresh" onPress={() => go(0)} />
          ) : (
            <StepButton label="다음" iconRight="chevron-forward" strong onPress={() => go(step + 1)} />
          )}
        </View>
        <ProgressBar value={(step + 1) / total} color={c.algo} height={3} />
      </View>

      {/* 설명은 모든 단계의 글을 같은 자리에 겹쳐 두고 지금 단계만 보이게 한다 — 상자 높이가 가장 긴 글에 맞춰져, 단계를 넘겨도 아래 그림이 움직이지 않는다 */}
      <View style={[styles.text, { backgroundColor: c.algoSoft }]}>
        <View style={[styles.badge, { backgroundColor: c.algo }]}>
          <Text variant="small" tint="#FFFFFF" weight="700">
            {step + 1}
          </Text>
        </View>
        <View style={styles.texts}>
          {trace.steps.map((s, i) => (
            <View
              key={i}
              style={[styles.textLayer, i !== step && styles.hidden]}
              accessibilityElementsHidden={i !== step}
              importantForAccessibility={i === step ? 'auto' : 'no-hide-descendants'}
              aria-hidden={i !== step}>
              <Inline text={s.text} variant="callout" color={c.text} />
            </View>
          ))}
        </View>
      </View>

      <TraceViews trace={trace} step={step} />

      {excerpt.length > 0 && (
        <View style={{ gap: 4 }}>
          <Text variant="small" color="textTertiary" weight="700">
            {`지금 실행 중인 줄 · ${LANGUAGE_LABEL[language]} ${lineRange(lines)}줄`}
          </Text>
          <CodeBlock
            bare
            showLineNumbers
            code={excerpt.flatMap((l) => (l.gap ? ['⋯', l.text] : [l.text])).join('\n')}
            lineLabels={excerpt.flatMap((l) => (l.gap ? ['', String(l.n)] : [String(l.n)]))}
            language={language}
            fontSize={12.5}
          />
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  mono: { fontFamily: fonts.mono },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepButton: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 14, height: 34, borderRadius: radius.pill },
  view: { gap: 6 },
  cells: { flexDirection: 'row', gap: 4, alignItems: 'flex-start' },
  column: { alignItems: 'center', gap: 2, minWidth: 34 },
  cell: { minWidth: 34, height: 34, paddingHorizontal: 5, borderWidth: 1, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  dashed: { borderStyle: 'dashed' },
  pointer: { lineHeight: 15, height: 15 },
  gridRow: { flexDirection: 'row', gap: 3, alignItems: 'center' },
  gridHead: { width: 32 },
  gridCell: { width: 32, height: 28, borderWidth: 1, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { width: 34, paddingRight: 3 },
  nodeWrap: { position: 'absolute', width: 60, alignItems: 'center', gap: 1 },
  node: { width: NODE, height: NODE, borderRadius: NODE / 2, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  edgeLabel: { position: 'absolute', width: 28, borderRadius: 4 },
  note: { paddingHorizontal: 3, borderRadius: 3 },
  vars: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  var: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderRadius: 7 },
  text: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 10, borderRadius: radius.sm },
  texts: { flex: 1, flexDirection: 'row', alignItems: 'flex-start' },
  textLayer: { width: '100%', marginRight: '-100%' },
  hidden: { opacity: 0 },
  badge: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
});

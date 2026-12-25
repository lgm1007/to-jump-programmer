/**
 * 알고리즘 동작 따라가기(AlgoTrace, docs/CONTENT_GUIDE.md 6장)의 순수 도우미.
 * 콘텐츠는 "입력 하나를 넣었을 때 단계마다의 자료구조 상태"를 데이터로 적고, 앱(components/algo-trace.tsx)이 그린다.
 * 이 파일은 React 없이 검증 스크립트 · 테스트 · 웹 빌드가 함께 쓴다.
 */
import type {
  AlgoTrace,
  SolveLanguage,
  TraceArrayView,
  TraceGraphView,
  TraceGridView,
  TraceMarks,
  TraceTone,
  TraceValue,
  TraceVarsView,
  TraceView,
} from '@/content/types';

export const TRACE_TONES: TraceTone[] = ['default', 'primary', 'success', 'warning', 'danger', 'muted'];
const SOLVE_LANGUAGES: SolveLanguage[] = ['python', 'javascript', 'java', 'kotlin', 'cpp'];

/** 휴대폰 폭에서 읽히도록 정한 한도 */
export const TRACE_LIMITS = {
  steps: [3, 16],
  views: [1, 4],
  regions: [2, 12],
  regionLines: 8,
  text: 200,
  textWarn: 140,
  arrayCells: 16,
  arrayCellsWarn: 10,
  cell: 8,
  cellWarn: 5,
  gridRows: 8,
  gridCols: 10,
  gridCell: 5,
  graphNodes: 10,
  graphX: 4,
  graphY: 3,
  vars: 6,
  varValue: 24,
} as const;

/** step(0부터) 단계의 그림 — views 정의 위에 그 단계의 state 를 덮어쓴 것 (앞 단계 상태는 이어받지 않는다) */
export function resolveTraceViews(trace: AlgoTrace, step: number): TraceView[] {
  const state = trace.steps[step]?.state ?? {};
  return trace.views.map((v) => ({ ...v, ...(state[v.id] ?? {}) }) as TraceView);
}

/** 그 단계에 실행 중인 코드 줄 (언어별) */
export function traceLines(trace: AlgoTrace, step: number, language: SolveLanguage): number[] {
  const at = trace.steps[step]?.at;
  return (at ? trace.regions[at]?.[language] : undefined) ?? [];
}

export interface ExcerptLine {
  /** 원래 코드의 줄 번호 (1부터) */
  n: number;
  text: string;
  /** 앞 줄과 번호가 이어지지 않음 (사이에 건너뛴 줄이 있다) */
  gap: boolean;
}

/** 코드에서 그 줄들만 뽑아 공통 들여쓰기를 뺀 것 — 따라가기 그림 옆에 "지금 실행 중인 줄"로 보여 준다 */
export function codeExcerpt(code: string, lines: number[]): ExcerptLine[] {
  const src = code.replace(/\r\n/g, '\n').replace(/^\n+/, '').replace(/\s+$/, '').split('\n');
  const picked = [...new Set(lines)].sort((a, b) => a - b).filter((n) => n >= 1 && n <= src.length);
  const indent = Math.min(...picked.map((n) => src[n - 1]).filter((t) => t.trim()).map((t) => t.match(/^\s*/)![0].length), Infinity);
  return picked.map((n, i) => ({ n, text: src[n - 1].slice(Number.isFinite(indent) ? indent : 0), gap: i > 0 && n !== picked[i - 1] + 1 }));
}

/** 색을 대상별로 뒤집는다 — { success: [1, 2] } → { '1': 'success', '2': 'success' } (같은 대상이 여러 색이면 뒤의 색) */
export function toneOf<T>(mark: TraceMarks<T> | undefined, key: (t: T) => string = String): Record<string, TraceTone> {
  const out: Record<string, TraceTone> = {};
  for (const tone of TRACE_TONES) for (const t of mark?.[tone] ?? []) out[key(t)] = tone;
  return out;
}

/** 배열 칸마다 그 칸을 가리키는 변수 이름들 (끝 다음 칸 = values.length 포함) */
export function pointersAt(view: TraceArrayView): string[][] {
  const out: string[][] = Array.from({ length: view.values.length + 1 }, () => []);
  for (const [name, i] of Object.entries(view.pointers ?? {})) if (out[i]) out[i].push(name);
  return out;
}

/** 모든 단계에서 한 칸에 겹치는 변수 이름 수의 최댓값 — 단계가 바뀌어도 그림 높이가 흔들리지 않게 자리를 잡아 둔다 */
export function maxPointerStack(trace: AlgoTrace, viewId: string): number {
  let max = 0;
  trace.steps.forEach((_, i) => {
    const v = resolveTraceViews(trace, i).find((x) => x.id === viewId);
    if (v?.type === 'array') max = Math.max(max, ...pointersAt(v).map((p) => p.length));
  });
  return max;
}

/** 어느 단계에선가 '끝 다음 칸'을 가리키는 변수가 있는지 — 있으면 그 칸을 늘 그려 둔다 */
export function usesEndSlot(trace: AlgoTrace, viewId: string): boolean {
  return trace.steps.some((_, i) => {
    const v = resolveTraceViews(trace, i).find((x) => x.id === viewId);
    return v?.type === 'array' && Object.values(v.pointers ?? {}).some((p) => p === v.values.length);
  });
}

/* ------------------------------------------------------------------ */
/* 검증                                                                 */
/* ------------------------------------------------------------------ */

export interface TraceProblem {
  level: 'error' | 'warn';
  message: string;
}

const plain = (s: string) => s.replace(/\*\*/g, '').replace(/`/g, '');
const isValue = (v: unknown): v is TraceValue => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));

/**
 * 구조 · 한도 검사. code 를 주면 구간(regions)의 줄 번호가 그 언어 코드의 의미 있는 줄인지도 본다.
 * 입력으로 실제 실행해 output 과 맞추는 일은 검증 스크립트가 한다.
 */
export function validateTrace(trace: AlgoTrace, code?: Record<SolveLanguage, string>): TraceProblem[] {
  const out: TraceProblem[] = [];
  const err = (message: string) => out.push({ level: 'error', message });
  const warn = (message: string) => out.push({ level: 'warn', message });
  const L = TRACE_LIMITS;
  if (!trace || typeof trace !== 'object') return [{ level: 'error', message: 'trace 가 객체가 아닙니다' }];
  if (!Array.isArray(trace.input)) err('input 은 파라미터 순서의 배열');
  if (trace.output === undefined) err('output 이 없습니다');

  // 코드 구간
  const regions = trace.regions && typeof trace.regions === 'object' ? trace.regions : {};
  const names = Object.keys(regions);
  if (names.length < L.regions[0] || names.length > L.regions[1]) err(`regions 는 ${L.regions[0]}~${L.regions[1]}개 (현재 ${names.length}개)`);
  for (const name of names) {
    if (!/^[a-z][a-z0-9-]*$/.test(name)) err(`regions 이름은 소문자 · 숫자 · 하이픈: ${name}`);
    for (const lang of SOLVE_LANGUAGES) {
      const lines = regions[name]?.[lang];
      const f = `regions.${name}.${lang}`;
      if (!Array.isArray(lines) || lines.length === 0) {
        err(`${f} 가 비어 있습니다`);
        continue;
      }
      if (lines.length > L.regionLines) warn(`${f} 가 ${lines.length}줄입니다 — 그 단계에 실행되는 줄만 고르세요 (${L.regionLines}줄 이하)`);
      const src = code?.[lang]?.replace(/^\n+/, '').replace(/\s+$/, '').split('\n');
      for (const n of lines) {
        if (!Number.isInteger(n) || n < 1) err(`${f}: 줄 번호 오류 ${n}`);
        else if (src) {
          if (n > src.length) err(`${f}: ${n}번째 줄이 없습니다 (코드 ${src.length}줄)`);
          else if (src[n - 1].trim() === '') warn(`${f}: ${n}번째 줄은 빈 줄입니다`);
          else if (/^\s*[}\])]+;?\s*$/.test(src[n - 1])) warn(`${f}: ${n}번째 줄은 닫는 괄호뿐입니다`);
        }
      }
    }
  }

  // 그림 정의
  const views = Array.isArray(trace.views) ? trace.views : [];
  if (views.length < L.views[0] || views.length > L.views[1]) err(`views 는 ${L.views[0]}~${L.views[1]}개`);
  const ids = new Set<string>();
  for (const v of views) {
    if (!v || typeof v.id !== 'string' || !/^[a-z][A-Za-z0-9-]*$/.test(v.id)) err(`views 의 id 오류: ${String(v?.id)}`);
    else if (ids.has(v.id)) err(`views 의 id 가 겹칩니다: ${v.id}`);
    else ids.add(v.id);
    if (!['array', 'grid', 'graph', 'vars'].includes(v?.type)) err(`views[${v?.id}].type 은 array | grid | graph | vars`);
  }

  // 단계
  const steps = Array.isArray(trace.steps) ? trace.steps : [];
  if (steps.length < L.steps[0] || steps.length > L.steps[1]) err(`steps 는 ${L.steps[0]}~${L.steps[1]}단계 (현재 ${steps.length}단계)`);
  const used = new Set<string>();
  steps.forEach((s, i) => {
    const f = `steps[${i}]`;
    if (!s || typeof s !== 'object') return err(`${f} 가 객체가 아닙니다`);
    if (typeof s.at !== 'string' || !names.includes(s.at)) err(`${f}.at '${String(s.at)}' 이 regions 에 없습니다`);
    else used.add(s.at);
    if (typeof s.text !== 'string' || plain(s.text).trim().length < 8) err(`${f}.text 가 비어 있거나 너무 짧습니다`);
    else {
      const len = plain(s.text).length;
      if (len > L.text) err(`${f}.text 가 너무 깁니다 (${len}자, 최대 ${L.text}자)`);
      else if (len > L.textWarn) warn(`${f}.text 가 깁니다 (${len}자, 권장 ${L.textWarn}자 이하)`);
      if ((s.text.match(/`/g) ?? []).length % 2) err(`${f}.text 의 백틱 짝이 맞지 않습니다`);
      if ((s.text.replace(/`[^`]*`/g, '').match(/\*\*/g) ?? []).length % 2) err(`${f}.text 의 굵게(**) 짝이 맞지 않습니다`);
    }
    for (const id of Object.keys(s.state ?? {})) if (!ids.has(id)) err(`${f}.state '${id}' 가 views 에 없습니다`);
    if (out.some((p) => p.level === 'error' && p.message.startsWith('views'))) return;
    for (const v of resolveTraceViews(trace, i)) checkView(v, `${f} ${v.id}`, err, warn);
  });
  for (const name of names) if (!used.has(name)) warn(`regions.${name} 을 가리키는 단계가 없습니다`);
  if (steps.length > 1 && new Set(steps.map((s) => s?.at)).size === 1) warn('모든 단계가 같은 코드 구간을 가리킵니다 — 구간을 나눠 실행 흐름이 보이게 하세요');
  return out;
}

function checkMarks<T>(mark: TraceMarks<T> | undefined, f: string, ok: (t: T) => boolean, err: (m: string) => void) {
  if (mark === undefined) return;
  if (!mark || typeof mark !== 'object' || Array.isArray(mark)) return err(`${f}.mark 는 { 색: [대상…] } 객체`);
  for (const [tone, list] of Object.entries(mark)) {
    if (!TRACE_TONES.includes(tone as TraceTone)) err(`${f}.mark 의 색 '${tone}' — ${TRACE_TONES.join(' | ')}`);
    else if (!Array.isArray(list)) err(`${f}.mark.${tone} 는 배열`);
    else for (const t of list as T[]) if (!ok(t)) err(`${f}.mark.${tone} 의 대상이 그림에 없습니다: ${JSON.stringify(t)}`);
  }
}

function checkView(v: TraceView, f: string, err: (m: string) => void, warn: (m: string) => void) {
  const L = TRACE_LIMITS;
  const cell = (x: unknown, where: string, max: number, warnAt: number) => {
    if (!isValue(x)) return err(`${where} 는 문자열 · 숫자여야 합니다: ${JSON.stringify(x)}`);
    const len = String(x).length;
    if (len > max) err(`${where} 가 너무 깁니다 (${len}자, 최대 ${max}자): ${String(x)}`);
    else if (len > warnAt) warn(`${where} 가 깁니다 (${len}자) — 칸이 넓어져 가로로 밀어 봐야 합니다: ${String(x)}`);
  };
  switch (v.type) {
    case 'array': {
      const a = v as TraceArrayView;
      if (!Array.isArray(a.values)) return err(`${f}.values 는 배열`);
      if (a.values.length > L.arrayCells) err(`${f}.values 는 ${L.arrayCells}칸까지 (현재 ${a.values.length}칸)`);
      else if (a.values.length > L.arrayCellsWarn) warn(`${f}.values 가 ${a.values.length}칸 — 휴대폰에서는 가로로 밀어 봐야 합니다`);
      a.values.forEach((x, i) => cell(x, `${f}.values[${i}]`, L.cell, L.cellWarn));
      if (a.keys !== undefined) {
        if (!Array.isArray(a.keys) || (a.keys.length !== 0 && a.keys.length !== a.values.length)) err(`${f}.keys 는 values 와 같은 길이 (숨기려면 [])`);
        else a.keys.forEach((x, i) => cell(x, `${f}.keys[${i}]`, L.cell, L.cellWarn));
      }
      checkMarks(a.mark, f, (i) => Number.isInteger(i) && i >= 0 && i < a.values.length, err);
      for (const [name, i] of Object.entries(a.pointers ?? {})) {
        if (!Number.isInteger(i) || i < 0 || i > a.values.length) err(`${f}.pointers.${name} = ${i} 가 범위(0~${a.values.length}) 밖입니다`);
        if (name.length > 8) warn(`${f}.pointers 이름이 깁니다: ${name}`);
      }
      break;
    }
    case 'grid': {
      const g = v as TraceGridView;
      if (!Array.isArray(g.rows) || g.rows.length === 0 || g.rows.some((r) => !Array.isArray(r))) return err(`${f}.rows 는 2차원 배열`);
      const cols = g.rows[0].length;
      if (g.rows.length > L.gridRows) err(`${f}.rows 는 ${L.gridRows}행까지`);
      if (cols > L.gridCols) err(`${f}.rows 는 ${L.gridCols}열까지`);
      if (g.rows.some((r) => r.length !== cols)) err(`${f}.rows 의 행 길이가 서로 다릅니다`);
      g.rows.forEach((r, i) => r.forEach((x, k) => cell(x, `${f}.rows[${i}][${k}]`, L.gridCell, 3)));
      if (g.rowLabels !== undefined && (!Array.isArray(g.rowLabels) || g.rowLabels.length !== g.rows.length)) err(`${f}.rowLabels 는 행 수(${g.rows.length})와 같은 길이`);
      if (g.colLabels !== undefined && (!Array.isArray(g.colLabels) || g.colLabels.length !== cols)) err(`${f}.colLabels 는 열 수(${cols})와 같은 길이`);
      g.rowLabels?.forEach((x, i) => cell(x, `${f}.rowLabels[${i}]`, L.cell, L.cellWarn));
      g.colLabels?.forEach((x, i) => cell(x, `${f}.colLabels[${i}]`, L.gridCell, 3));
      checkMarks(g.mark, f, (t) => Array.isArray(t) && t.length === 2 && Number.isInteger(t[0]) && Number.isInteger(t[1]) && t[0] >= 0 && t[0] < g.rows.length && t[1] >= 0 && t[1] < cols, err);
      break;
    }
    case 'graph': {
      const g = v as TraceGraphView;
      if (!Array.isArray(g.nodes) || g.nodes.length === 0 || !Array.isArray(g.edges)) return err(`${f}: nodes · edges 배열이 필요합니다`);
      if (g.nodes.length > L.graphNodes) err(`${f}.nodes 는 ${L.graphNodes}개까지`);
      const nodeIds = new Set<string>();
      for (const n of g.nodes) {
        if (typeof n.id !== 'string' || !n.id) err(`${f}.nodes 의 id 가 비어 있습니다`);
        else if (nodeIds.has(n.id)) err(`${f}.nodes 의 id 가 겹칩니다: ${n.id}`);
        else nodeIds.add(n.id);
        if (typeof n.x !== 'number' || n.x < 0 || n.x > L.graphX) err(`${f}.nodes[${n.id}].x 는 0~${L.graphX}`);
        if (typeof n.y !== 'number' || n.y < 0 || n.y > L.graphY) err(`${f}.nodes[${n.id}].y 는 0~${L.graphY}`);
        cell(n.label ?? n.id, `${f}.nodes[${n.id}] 이름`, 4, 3);
      }
      const at = g.nodes.map((n) => `${n.x},${n.y}`);
      if (new Set(at).size !== at.length) err(`${f}.nodes 에 같은 위치의 노드가 있습니다`);
      const edgeKeys = new Set<string>();
      for (const e of g.edges) {
        if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) err(`${f}.edges ${e.from}-${e.to}: 없는 노드`);
        edgeKeys.add(`${e.from}-${e.to}`);
        if (e.label !== undefined) cell(e.label, `${f}.edges ${e.from}-${e.to} 글`, 4, 3);
      }
      checkMarks(g.mark, f, (id) => nodeIds.has(id), err);
      if (g.edgeMark !== undefined) {
        checkMarks(g.edgeMark, `${f} edgeMark →`, (k) => edgeKeys.has(k) || (!g.directed && edgeKeys.has(String(k).split('-').reverse().join('-'))), err);
      }
      for (const [id, note] of Object.entries(g.notes ?? {})) {
        if (!nodeIds.has(id)) err(`${f}.notes 의 노드 '${id}' 가 없습니다`);
        cell(note, `${f}.notes.${id}`, 8, 6);
      }
      break;
    }
    case 'vars': {
      const x = v as TraceVarsView;
      if (!x.values || typeof x.values !== 'object' || Array.isArray(x.values)) return err(`${f}.values 는 { 이름: 값 } 객체`);
      const keys = Object.keys(x.values);
      if (keys.length === 0 || keys.length > L.vars) err(`${f}.values 는 1~${L.vars}개`);
      for (const k of keys) cell(x.values[k], `${f}.values.${k}`, L.varValue, 16);
      checkMarks(x.mark, f, (k) => keys.includes(k), err);
      break;
    }
  }
}

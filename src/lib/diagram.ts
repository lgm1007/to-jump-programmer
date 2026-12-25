/**
 * 다이어그램 문법 (docs/CONTENT_GUIDE.md 2-1) — RichText 의 ```diagram 코드 블록에 JSON 으로 쓴다.
 * 콘텐츠는 그림의 "데이터"만 적고, 앱(components/diagram.tsx)과 웹 정적 페이지(scripts/lib/prerender.ts)가 그린다.
 * 그래서 다크 모드 · 글자 크기 · 화면 폭에 자동으로 맞고, 화면 낭독기용 설명(describeDiagram)도 데이터에서 만든다.
 * 이 파일은 순수 함수만 둔다 (React 없음) — 검증 스크립트 · 테스트 · 웹 빌드가 함께 쓴다.
 */
/** 인라인 문법(**굵게**, `코드`)을 뺀 글 — markdown.ts 가 이 파일을 쓰므로 거꾸로 가져오지 않는다 */
function plainText(s: string): string {
  return s.replace(/\*\*/g, '').replace(/`/g, '');
}

/** 상자 색 — 화면 테마 색으로 바뀐다 */
export type DiagramTone = 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'muted';
export const DIAGRAM_TONES: DiagramTone[] = ['default', 'primary', 'success', 'warning', 'danger', 'muted'];

/** 상자 하나 — label 은 짧게, 덧붙일 말은 note. 둘 다 인라인 문법(**굵게**, `코드`) 가능 */
export interface DiagramBox {
  label: string;
  note?: string;
  tone?: DiagramTone;
}

/**
 * 따라가기 한 단계 — focus 로 가리킨 부분을 강조하고, text 로 그 순간 무슨 일이 왜 일어나는지 설명한다.
 * focus 는 1부터 세는 번호다 (walkTargets 참고):
 * flow '3'(3번째 단계) · '3.2'(그 단계의 2번째 상자), sequence '3'(3번째 메시지 · 메모),
 * layers '2'(2번째 행 전체) · '2.1'(그 행의 1번째 상자), tree '1'(루트) · '1.2'(루트의 2번째 자식) · '1.2.1',
 * timeline '2'(2번째 레인의 막대 전체) · '2.3'(그 레인의 3번째 막대) · 'm1'(1번째 표시선)
 */
export interface WalkStep {
  focus: (string | number)[];
  /** 이 단계 설명 (인라인 문법, 한두 문장) */
  text: string;
}

interface DiagramBase {
  /** 그림 위 제목 (선택, 짧게) */
  title?: string;
  /** 그림 아래 설명 — 이 그림이 보여 주는 핵심 한두 문장. 화면 낭독기에도 읽힌다 (필수) */
  caption: string;
  /** 단계별 따라가기 (선택) — 동작 원리 · 처리 순서를 한 단계씩 눌러 가며 본다 */
  walk?: WalkStep[];
}

/** 흐름 — 위에서 아래로 이어지는 단계. 한 단계에 상자를 나란히(items) 두면 갈래 · 병렬 */
export interface FlowStep {
  label?: string;
  note?: string;
  tone?: DiagramTone;
  /** 앞 단계에서 이 단계로 오는 화살표 옆 글 (짧게) */
  arrow?: string;
  /** 나란히 놓는 상자 2~3개 (있으면 label 은 묶음 이름으로 위에 보임) */
  items?: DiagramBox[];
}
export interface FlowDiagram extends DiagramBase {
  type: 'flow';
  steps: FlowStep[];
}

/** 순서도 — 참여자 사이에 오가는 메시지 (TCP 핸드셰이크, OAuth …) */
export interface SequenceMessage {
  from?: string;
  to?: string;
  label?: string;
  /** 응답 · 돌려주는 메시지 (점선) */
  reply?: boolean;
  /** from/to 없이 note 만 쓰면 전체 폭 메모 줄 */
  note?: string;
}
export interface SequenceDiagram extends DiagramBase {
  type: 'sequence';
  actors: string[];
  messages: SequenceMessage[];
}

/** 계층 — 위에서 아래로 쌓인 층(OSI, 메모리 구조). columns 를 주면 표처럼 열을 맞추고 span 으로 칸을 합친다 */
export interface LayerItem extends DiagramBox {
  span?: number;
}
export interface LayerRow {
  label?: string;
  items: LayerItem[];
}
export interface LayersDiagram extends DiagramBase {
  type: 'layers';
  columns?: string[];
  rows: LayerRow[];
}

/** 트리 — 위에서 아래로 갈라지는 구조 (B+Tree, 힙, DOM, 쿠버네티스 오브젝트) */
export interface TreeNode extends DiagramBox {
  children?: TreeNode[];
}
export interface TreeDiagram extends DiagramBase {
  type: 'tree';
  root: TreeNode;
}

/** 타임라인 — 시간축 위의 막대 (CPU 스케줄링, GC 정지, 배포 단계) */
export interface TimelineBar {
  start: number;
  end: number;
  label?: string;
  tone?: DiagramTone;
}
export interface TimelineLane {
  label: string;
  bars: TimelineBar[];
}
export interface TimelineMark {
  at: number;
  label: string;
}
export interface TimelineDiagram extends DiagramBase {
  type: 'timeline';
  /** 눈금 단위 (ms, 초, 분 …) */
  unit?: string;
  start: number;
  end: number;
  /** 눈금 위치 (없으면 자동) */
  ticks?: number[];
  lanes: TimelineLane[];
  /** 세로 표시선 (타임아웃, 배포 시각 …) */
  marks?: TimelineMark[];
}

export type Diagram = FlowDiagram | SequenceDiagram | LayersDiagram | TreeDiagram | TimelineDiagram;
export const DIAGRAM_TYPES = ['flow', 'sequence', 'layers', 'tree', 'timeline'] as const;

/** 휴대폰 폭에서 읽히도록 정한 한도 */
export const DIAGRAM_LIMITS = {
  label: 40,
  labelWarn: 28,
  note: 90,
  noteWarn: 64,
  flowSteps: [2, 8],
  flowItems: [2, 3],
  actors: [2, 4],
  actorName: 12,
  messages: [1, 12],
  layerRows: [1, 8],
  layerColumns: [2, 4],
  layerItems: [1, 4],
  treeDepth: 4,
  treeChildren: 4,
  treeLeaves: 8,
  timelineLanes: [1, 5],
  timelineBars: 16,
  timelineMarks: 4,
  walkSteps: [2, 10],
  walkFocus: [1, 6],
  walkText: 200,
  walkTextWarn: 140,
} as const;

export type DiagramParse = { ok: true; diagram: Diagram } | { ok: false; error: string };

/** ```diagram 블록의 JSON 을 읽는다. 구조 검사는 validateDiagram */
export function parseDiagram(source: string): DiagramParse {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch (e) {
    return { ok: false, error: `JSON 을 읽을 수 없습니다: ${(e as Error).message}` };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, error: 'JSON 객체여야 합니다' };
  const type = (value as { type?: unknown }).type;
  if (!DIAGRAM_TYPES.includes(type as Diagram['type'])) {
    return { ok: false, error: `type 은 ${DIAGRAM_TYPES.join(' | ')} 중 하나여야 합니다 (현재: ${String(type)})` };
  }
  const errors = validateDiagram(value as Diagram).filter((p) => p.level === 'error');
  if (errors.length) return { ok: false, error: errors[0].message };
  return { ok: true, diagram: value as Diagram };
}

export interface DiagramProblem {
  level: 'error' | 'warn';
  message: string;
}

/** 구조 · 한도 검사 — 오류(error)는 그릴 수 없거나 휴대폰에서 읽히지 않는 것, 경고(warn)는 너무 긴 글 */
export function validateDiagram(d: Diagram): DiagramProblem[] {
  const out: DiagramProblem[] = [];
  const err = (message: string) => out.push({ level: 'error', message });
  const warn = (message: string) => out.push({ level: 'warn', message });
  const L = DIAGRAM_LIMITS;
  const text = (v: unknown, field: string, max: number, warnAt: number, required = true) => {
    if (v === undefined && !required) return;
    if (typeof v !== 'string' || !v.trim()) return err(`${field} 가 비어 있습니다`);
    const len = plainText(v).length;
    if (len > max) err(`${field} 가 너무 깁니다 (${len}자, 최대 ${max}자): ${v.slice(0, 30)}`);
    else if (len > warnAt) warn(`${field} 가 깁니다 (${len}자, 권장 ${warnAt}자 이하) — 휴대폰에서 여러 줄로 접힙니다: ${v.slice(0, 30)}`);
  };
  const tone = (v: unknown, field: string) => {
    if (v !== undefined && !DIAGRAM_TONES.includes(v as DiagramTone)) err(`${field}.tone 은 ${DIAGRAM_TONES.join(' | ')}`);
  };
  const box = (b: DiagramBox | undefined, field: string) => {
    if (!b || typeof b !== 'object') return err(`${field} 가 없습니다`);
    text(b.label, `${field}.label`, L.label, L.labelWarn);
    text(b.note, `${field}.note`, L.note, L.noteWarn, false);
    tone(b.tone, field);
  };
  const range = (n: unknown, [min, max]: readonly [number, number], field: string) => {
    if (typeof n !== 'number' || n < min || n > max) err(`${field} 는 ${min}~${max}개`);
  };

  if (typeof d.caption !== 'string' || plainText(d.caption).trim().length < 10) err('caption(그림 설명)은 10자 이상 필수입니다');
  else if (plainText(d.caption).length > 200) warn('caption 이 깁니다 (200자 이하 권장)');
  text(d.title, 'title', L.label, L.labelWarn, false);

  switch (d.type) {
    case 'flow': {
      if (!Array.isArray(d.steps)) return [...out, { level: 'error', message: 'steps 배열이 없습니다' }];
      range(d.steps.length, L.flowSteps, 'steps');
      d.steps.forEach((s, i) => {
        const f = `steps[${i}]`;
        text(s.arrow, `${f}.arrow`, 24, 16, false);
        if (s.items !== undefined) {
          if (!Array.isArray(s.items)) return err(`${f}.items 는 배열`);
          range(s.items.length, L.flowItems, `${f}.items`);
          s.items.forEach((b, k) => box(b, `${f}.items[${k}]`));
          text(s.label, `${f}.label`, L.label, L.labelWarn, false);
          tone(s.tone, f);
        } else {
          box(s as DiagramBox, f);
        }
      });
      break;
    }
    case 'sequence': {
      if (!Array.isArray(d.actors) || !Array.isArray(d.messages)) return [...out, { level: 'error', message: 'actors · messages 배열이 필요합니다' }];
      range(d.actors.length, L.actors, 'actors');
      d.actors.forEach((a, i) => text(a, `actors[${i}]`, L.actorName, 8));
      if (new Set(d.actors).size !== d.actors.length) err('actors 에 같은 이름이 있습니다');
      range(d.messages.length, L.messages, 'messages');
      d.messages.forEach((m, i) => {
        const f = `messages[${i}]`;
        if (m.from === undefined && m.to === undefined) {
          text(m.note, `${f}.note`, L.note, L.noteWarn);
          return;
        }
        if (!d.actors.includes(m.from as string)) err(`${f}.from '${m.from}' 이 actors 에 없습니다`);
        if (!d.actors.includes(m.to as string)) err(`${f}.to '${m.to}' 이 actors 에 없습니다`);
        text(m.label, `${f}.label`, L.label, L.labelWarn);
        text(m.note, `${f}.note`, L.note, L.noteWarn, false);
      });
      break;
    }
    case 'layers': {
      if (!Array.isArray(d.rows)) return [...out, { level: 'error', message: 'rows 배열이 없습니다' }];
      range(d.rows.length, L.layerRows, 'rows');
      if (d.columns !== undefined) {
        if (!Array.isArray(d.columns)) return [...out, { level: 'error', message: 'columns 는 배열' }];
        range(d.columns.length, L.layerColumns, 'columns');
        d.columns.forEach((c, i) => text(c, `columns[${i}]`, 20, 12));
      }
      d.rows.forEach((r, i) => {
        const f = `rows[${i}]`;
        text(r.label, `${f}.label`, 14, 8, false);
        if (!Array.isArray(r.items)) return err(`${f}.items 는 배열`);
        r.items.forEach((b, k) => {
          box(b, `${f}.items[${k}]`);
          if (b.span !== undefined && (!Number.isInteger(b.span) || b.span < 1)) err(`${f}.items[${k}].span 은 1 이상 정수`);
        });
        const spans = r.items.reduce((n, b) => n + (b.span ?? 1), 0);
        if (d.columns) {
          if (spans !== d.columns.length) err(`${f}: 칸 수(span 합 ${spans})가 columns ${d.columns.length}개와 다릅니다`);
        } else {
          range(r.items.length, L.layerItems, `${f}.items`);
        }
      });
      break;
    }
    case 'tree': {
      if (!d.root || typeof d.root !== 'object') return [...out, { level: 'error', message: 'root 가 없습니다' }];
      let nodes = 0;
      const walk = (n: TreeNode, depth: number, f: string) => {
        nodes++;
        box(n, f);
        if (depth > L.treeDepth) err(`${f}: 트리 깊이는 ${L.treeDepth}단계까지`);
        if (n.children !== undefined) {
          if (!Array.isArray(n.children) || n.children.length === 0) return err(`${f}.children 는 1개 이상인 배열 (없으면 빼세요)`);
          if (n.children.length > L.treeChildren) err(`${f}.children 는 ${L.treeChildren}개까지`);
          n.children.forEach((c, i) => walk(c, depth + 1, `${f}.children[${i}]`));
        }
      };
      walk(d.root, 1, 'root');
      const leaves = countLeaves(d.root);
      if (leaves > L.treeLeaves) err(`잎(맨 아래 상자)은 ${L.treeLeaves}개까지 (현재 ${leaves}개)`);
      if (nodes > 16) err(`상자는 16개까지 (현재 ${nodes}개)`);
      break;
    }
    case 'timeline': {
      if (!Array.isArray(d.lanes)) return [...out, { level: 'error', message: 'lanes 배열이 없습니다' }];
      if (typeof d.start !== 'number' || typeof d.end !== 'number' || !(d.end > d.start)) err('start < end 인 숫자여야 합니다');
      text(d.unit, 'unit', 6, 4, false);
      range(d.lanes.length, L.timelineLanes, 'lanes');
      let bars = 0;
      const inRange = (v: number) => typeof v === 'number' && v >= d.start && v <= d.end;
      d.lanes.forEach((lane, i) => {
        const f = `lanes[${i}]`;
        text(lane.label, `${f}.label`, 12, 8);
        if (!Array.isArray(lane.bars)) return err(`${f}.bars 는 배열`);
        lane.bars.forEach((b, k) => {
          bars++;
          if (!inRange(b.start) || !inRange(b.end) || !(b.end > b.start)) err(`${f}.bars[${k}]: start < end 이고 ${d.start}~${d.end} 안이어야 합니다`);
          text(b.label, `${f}.bars[${k}].label`, 16, 10, false);
          tone(b.tone, `${f}.bars[${k}]`);
        });
      });
      if (bars > L.timelineBars) err(`막대는 ${L.timelineBars}개까지`);
      d.ticks?.forEach((t, i) => !inRange(t) && err(`ticks[${i}] 가 범위 밖입니다`));
      if (d.marks !== undefined) {
        if (d.marks.length > L.timelineMarks) err(`marks 는 ${L.timelineMarks}개까지`);
        d.marks.forEach((m, i) => {
          if (!inRange(m.at)) err(`marks[${i}].at 이 범위 밖입니다`);
          text(m.label, `marks[${i}].label`, 16, 10);
        });
      }
      break;
    }
  }

  if (d.walk !== undefined) {
    if (!Array.isArray(d.walk)) return [...out, { level: 'error', message: 'walk 는 배열' }];
    range(d.walk.length, L.walkSteps, 'walk');
    // 구조 오류가 있으면 번호를 셀 수 없다
    const targets = out.some((p) => p.level === 'error') ? null : new Set(walkTargets(d));
    d.walk.forEach((s, i) => {
      const f = `walk[${i}]`;
      if (!s || typeof s !== 'object') return err(`${f} 가 객체가 아닙니다`);
      text(s.text, `${f}.text`, L.walkText, L.walkTextWarn);
      if (!Array.isArray(s.focus)) return err(`${f}.focus 는 배열`);
      range(s.focus.length, L.walkFocus, `${f}.focus`);
      s.focus.forEach((r) => {
        if (targets && !targets.has(String(r))) err(`${f}.focus '${r}' 가 그림에 없습니다 (1부터 세는 번호 — ${walkRefHint(d)})`);
      });
      if (new Set(s.focus.map(String)).size !== s.focus.length) err(`${f}.focus 에 같은 번호가 있습니다`);
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 따라가기 — focus 번호 풀기 · 단계별 강조 수준                           */
/* ------------------------------------------------------------------ */

function walkRefHint(d: Diagram): string {
  switch (d.type) {
    case 'flow':
      return "'단계' 또는 '단계.상자'";
    case 'sequence':
      return "'메시지 번호'";
    case 'layers':
      return "'행' 또는 '행.상자'";
    case 'tree':
      return "'1'(루트) · '1.2'(루트의 2번째 자식)";
    case 'timeline':
      return "'레인' · '레인.막대' · 'm표시선'";
  }
}

/**
 * 그림의 가장 작은 조각(잎)마다 붙는 번호 — 화면이 조각마다 강조 수준을 묻는 열쇠.
 * flow: 상자 하나짜리 단계 'i', 나란한 상자 'i.k' / sequence: 'i' / layers: 'r.k' / tree: 경로 / timeline: 'l.b' · 'mK'
 */
export function walkLeaves(d: Diagram): string[] {
  switch (d.type) {
    case 'flow':
      return d.steps.flatMap((s, i) => (s.items?.length ? s.items.map((_, k) => `${i + 1}.${k + 1}`) : [`${i + 1}`]));
    case 'sequence':
      return d.messages.map((_, i) => `${i + 1}`);
    case 'layers':
      return d.rows.flatMap((r, i) => r.items.map((_, k) => `${i + 1}.${k + 1}`));
    case 'tree': {
      const walk = (n: TreeNode, path: string): string[] => [path, ...(n.children ?? []).flatMap((c, i) => walk(c, `${path}.${i + 1}`))];
      return walk(d.root, '1');
    }
    case 'timeline':
      return [...d.lanes.flatMap((l, i) => l.bars.map((_, k) => `${i + 1}.${k + 1}`)), ...(d.marks ?? []).map((_, i) => `m${i + 1}`)];
  }
}

/** focus 번호 하나가 가리키는 조각들 — 묶음 번호(flow 의 나란한 단계 · layers 의 행 · timeline 의 레인)는 그 안의 조각 전체 */
export function walkExpand(d: Diagram, ref: string | number): string[] {
  const r = String(ref);
  const leaves = walkLeaves(d);
  if (leaves.includes(r)) return [r];
  if (d.type === 'tree') return [];
  const inside = leaves.filter((l) => l.startsWith(`${r}.`));
  return /^\d+$/.test(r) ? inside : [];
}

/** focus 에 쓸 수 있는 번호 전부 (조각 + 묶음) */
export function walkTargets(d: Diagram): string[] {
  const leaves = walkLeaves(d);
  if (d.type === 'tree') return leaves;
  const groups = new Set(leaves.filter((l) => l.includes('.')).map((l) => l.split('.')[0]));
  return [...new Set([...leaves, ...groups])];
}

/** 따라가기 중 조각의 강조 수준 — 지금 단계(focus) · 지나온 단계(seen) · 아직 안 온 단계(ahead) · 어느 단계에도 없음(rest) */
export type WalkLevel = 'focus' | 'seen' | 'ahead' | 'rest';

/** step(0부터) 단계에서 조각마다의 강조 수준 */
export function walkLevels(d: Diagram, step: number): Record<string, WalkLevel> {
  const out: Record<string, WalkLevel> = {};
  for (const leaf of walkLeaves(d)) out[leaf] = 'rest';
  (d.walk ?? []).forEach((s, i) => {
    for (const leaf of s.focus.flatMap((r) => walkExpand(d, r))) {
      if (i === step) out[leaf] = 'focus';
      else if (out[leaf] !== 'focus') out[leaf] = i < step ? 'seen' : out[leaf] === 'seen' ? 'seen' : 'ahead';
    }
  });
  return out;
}

/** 조각을 눌렀을 때 갈 단계 — 그 조각을 가리키는 단계 중 지금(current) 다음 것부터 돌아가며 찾는다. 없으면 -1 */
export function walkStepFor(d: Diagram, leaf: string, current: number | null = null): number {
  const steps = (d.walk ?? []).flatMap((s, i) => (s.focus.some((r) => walkExpand(d, r).includes(leaf)) ? [i] : []));
  if (!steps.length) return -1;
  return steps.find((i) => current === null || i > current) ?? steps[0];
}

/** 따라가기 말풍선을 둘 줄(0부터) — flow 는 단계, sequence 는 메시지, layers 는 행. 그 단계가 가리키는 맨 아래 줄 */
export function walkAnchorRow(d: Diagram, step: number): number {
  const s = d.walk?.[step];
  if (!s) return -1;
  const rows = s.focus.flatMap((r) => walkExpand(d, r)).map((leaf) => Number(leaf.split('.')[0]) - 1);
  return rows.length ? Math.max(...rows) : -1;
}

/* ------------------------------------------------------------------ */
/* 배치 도우미 — 퍼센트로만 계산해 화면 크기를 재지 않고 앱 · 웹이 같게 그린다 */
/* ------------------------------------------------------------------ */

export function countLeaves(n: TreeNode): number {
  return n.children?.length ? n.children.reduce((s, c) => s + countLeaves(c), 0) : 1;
}

export function treeDepth(n: TreeNode): number {
  return 1 + (n.children?.length ? Math.max(...n.children.map(treeDepth)) : 0);
}

/** 트리 한 층의 칸 — 노드(또는 위에서 끝난 가지의 빈칸)와 그 칸이 차지하는 잎 수(flex), 따라가기 번호(path, 루트 '1') */
export interface TreeCell {
  node: TreeNode | null;
  flex: number;
  path: string | null;
}

/** depth(0부터) 층을 왼쪽부터 칸으로 나눈다. 칸 너비는 그 아래 잎 수에 비례 */
export function treeRow(root: TreeNode, depth: number): TreeCell[] {
  const walk = (n: TreeNode, d: number, path: string): TreeCell[] => {
    if (d === depth) return [{ node: n, flex: countLeaves(n), path }];
    if (!n.children?.length) return [{ node: null, flex: 1, path: null }];
    return n.children.flatMap((c, i) => walk(c, d + 1, `${path}.${i + 1}`));
  };
  return walk(root, 0, '1');
}

/** depth 층과 depth+1 층을 잇는 선 — 부모 · 자식 가운데 위치(0~1) */
export interface TreeLink {
  parent: number;
  children: number[];
}
export function treeLinks(root: TreeNode, depth: number): TreeLink[] {
  const total = countLeaves(root);
  const links: TreeLink[] = [];
  const walk = (n: TreeNode, d: number, start: number) => {
    const leaves = countLeaves(n);
    if (d === depth) {
      if (n.children?.length) {
        let s = start;
        const children = n.children.map((c) => {
          const w = countLeaves(c);
          const center = (s + w / 2) / total;
          s += w;
          return center;
        });
        links.push({ parent: (start + leaves / 2) / total, children });
      }
      return;
    }
    let s = start;
    for (const c of n.children ?? []) {
      walk(c, d + 1, s);
      s += countLeaves(c);
    }
  };
  walk(root, 0, 0);
  return links;
}

/** 타임라인 눈금 — 지정이 없으면 1 · 2 · 5 배수로 6개 안팎 */
export function timelineTicks(d: TimelineDiagram): number[] {
  if (d.ticks?.length) return d.ticks;
  const span = d.end - d.start;
  const raw = span / 6;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const ticks: number[] = [];
  for (let t = Math.ceil(d.start / step) * step; t <= d.end + 1e-9; t += step) ticks.push(Number(t.toFixed(6)));
  return ticks;
}

/** 시간 → 0~1 위치 */
export function timelinePos(d: TimelineDiagram, t: number): number {
  return (t - d.start) / (d.end - d.start);
}

/** 순서도의 메시지가 걸치는 구간 (참여자 가운데 기준 0~1) */
export function sequenceSpan(d: SequenceDiagram, m: SequenceMessage): { left: number; right: number; toRight: boolean; self: boolean } {
  const n = d.actors.length;
  const a = d.actors.indexOf(m.from as string);
  const b = d.actors.indexOf(m.to as string);
  const center = (i: number) => (i + 0.5) / n;
  if (a === b) return { left: a / n, right: (a + 1) / n, toRight: true, self: true };
  return { left: center(Math.min(a, b)), right: center(Math.max(a, b)), toRight: b > a, self: false };
}

/**
 * 메시지 글을 둘 가로 구간 — 화살표 가운데를 중심으로, 화면 안에서 좌우 대칭으로 넓힐 수 있는 만큼(최대 90%).
 * 이웃한 참여자 사이 화살표(폭 25~50%)에 글을 가두면 휴대폰에서 한 글자씩 접히기 때문
 */
export function sequenceTextBand(span: { left: number; right: number }): { left: number; right: number } {
  const center = (span.left + span.right) / 2;
  const half = Math.max((span.right - span.left) / 2, Math.min(center, 1 - center, 0.45));
  return { left: center - half, right: center + half };
}

/* ------------------------------------------------------------------ */
/* 글로 된 설명 — 화면 낭독기 · 웹 이미지 대체 텍스트                        */
/* ------------------------------------------------------------------ */

const p = (s?: string) => (s ? plainText(s) : '');
const boxText = (b: { label?: string; note?: string }) => [p(b.label), p(b.note)].filter(Boolean).join(' — ');

export function describeDiagram(d: Diagram): string {
  const head = [p(d.title), p(d.caption)].filter(Boolean).join('. ');
  let body = '';
  switch (d.type) {
    case 'flow':
      body = d.steps
        .map((s, i) => {
          const main = s.items?.length ? `${s.label ? `${p(s.label)}: ` : ''}${s.items.map(boxText).join(', ')}` : boxText(s);
          return `${i + 1}. ${s.arrow ? `(${p(s.arrow)}) ` : ''}${main}`;
        })
        .join(' ');
      break;
    case 'sequence':
      body = d.messages
        .map((m) => (m.from === undefined && m.to === undefined ? `[${p(m.note)}]` : `${m.from} → ${m.to}: ${p(m.label)}${m.note ? ` (${p(m.note)})` : ''}`))
        .join(' / ');
      break;
    case 'layers':
      body = d.rows.map((r) => `${r.label ? `${p(r.label)}: ` : ''}${r.items.map(boxText).join(', ')}`).join(' / ');
      break;
    case 'tree': {
      const walk = (n: TreeNode): string => (n.children?.length ? `${boxText(n)} (${n.children.map(walk).join(', ')})` : boxText(n));
      body = walk(d.root);
      break;
    }
    case 'timeline':
      body = d.lanes
        .map((l) => `${p(l.label)}: ${l.bars.map((b) => `${b.label ? `${p(b.label)} ` : ''}${b.start}~${b.end}${d.unit ?? ''}`).join(', ')}`)
        .join(' / ');
      break;
  }
  const walk = d.walk?.length ? ` 따라가기: ${d.walk.map((s, i) => `${i + 1}. ${p(s.text)}`).join(' ')}` : '';
  return `그림: ${head}. ${body}${walk}`.trim();
}

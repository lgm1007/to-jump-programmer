/**
 * 읽기 쉬운 글 점검 (docs/CONTENT_GUIDE.md 1-1) — 설명 글에서 한 번에 읽히지 않는 문장 · 문단을 찾는다.
 * 순수 함수만 둔다: 점검 스크립트(scripts/readability.ts) · 검증 스크립트 · 테스트가 함께 쓴다.
 */
import { parseMarkdown, type InlineSpan } from './markdown';

/** 이 길이(글자 수, 인라인 문법 제외)를 넘으면 나눠 쓴다 */
export const READABILITY = {
  /** 한 문장 */
  sentence: 120,
  /** 한 문단 */
  paragraph: 320,
  /** 목록 항목 하나 */
  item: 200,
  /** 괄호 풀이 하나 */
  paren: 40,
  /** 한 문장 안의 괄호 풀이 수 (짧은 표기 — 8자 미만 — 는 세지 않는다) */
  parens: 2,
} as const;

export type ReadabilityKind = 'sentence' | 'paragraph' | 'item' | 'paren' | 'parens';

export interface ReadabilityIssue {
  kind: ReadabilityKind;
  /** 길이(글자 수) 또는 괄호 수 */
  size: number;
  /** 문제 구간 (평문) */
  text: string;
}

export const READABILITY_LABEL: Record<ReadabilityKind, string> = {
  sentence: '긴 문장',
  paragraph: '긴 문단',
  item: '긴 목록 항목',
  paren: '긴 괄호 풀이',
  parens: '괄호가 겹친 문장',
};

/** 평문으로 — 인라인 코드 안의 괄호 · 문장 부호는 전각 문자로 바꿔, 함수 호출 `f(x)` 가 괄호 풀이로 · `a.b` 가 문장 끝으로 잡히지 않게 한다 (글자 수는 그대로) */
const CODE_MASK: Record<string, string> = { '(': '（', ')': '）', '.': '．', '?': '？', '!': '！' };
/** 인라인 코드 구간의 앞뒤에 넣는 표시 — 괄호 풀이 길이를 잴 때 코드는 빼려고 (길이를 잴 때는 지운다) */
const CODE_OPEN = '\u0001';
const CODE_CLOSE = '\u0002';
const plain = (spans: InlineSpan[]) =>
  spans.map((s) => (s.code ? `${CODE_OPEN}${s.text.replace(/[().?!]/g, (ch) => CODE_MASK[ch])}${CODE_CLOSE}` : s.text)).join('');
const unmark = (text: string) => text.replace(/[\u0001\u0002]/g, '');
/** 괄호 안에서 코드를 뺀 글 — `(\`repo.find(id)\`)` 처럼 코드를 가리키는 괄호는 풀이가 아니다 */
const proseOf = (paren: string) => paren.replace(/\u0001[^\u0002]*\u0002/g, '');

/** 괄호 밖의 마침표 · 물음표 · 느낌표에서 문장을 끊는다 (소수점 · `v1.2` 처럼 뒤에 공백이 없는 점은 끊지 않는다) */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    // 반열린 구간 표기 `(j, i]` · `[lo, hi)` 는 괄호 짝이 맞지 않는다 — 대괄호와 섞인 괄호는 세지 않는다
    if (ch === '(' && !/^[^()[\]]{0,12}\]/.test(text.slice(i + 1))) depth++;
    if (ch === ')' && !/\[[^()[\]]{0,12}$/.test(text.slice(0, i))) depth = Math.max(0, depth - 1);
    cur += ch;
    const next = text[i + 1];
    if (depth === 0 && (ch === '.' || ch === '?' || ch === '!') && (next === undefined || next === ' ' || next === '\n')) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** 가장 바깥 괄호의 내용들 */
export function parentheticals(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') {
      if (depth === 0) start = i + 1;
      depth++;
    } else if (text[i] === ')' && depth > 0) {
      depth--;
      if (depth === 0) out.push(text.slice(start, i));
    }
  }
  return out;
}

function checkUnit(marked: string, kind: 'paragraph' | 'item', out: ReadabilityIssue[]) {
  const limit = kind === 'paragraph' ? READABILITY.paragraph : READABILITY.item;
  const text = unmark(marked);
  if (text.length > limit) out.push({ kind, size: text.length, text });
  for (const s of splitSentences(marked)) {
    const sentence = unmark(s);
    if (sentence.length > READABILITY.sentence) out.push({ kind: 'sentence', size: sentence.length, text: sentence });
    const parens = parentheticals(s).map((p) => ({ text: unmark(p), prose: proseOf(p).trim().length }));
    for (const p of parens) if (p.prose > READABILITY.paren) out.push({ kind: 'paren', size: p.prose, text: `(${p.text})` });
    const glosses = parens.filter((p) => p.prose >= 8);
    if (glosses.length > READABILITY.parens) out.push({ kind: 'parens', size: glosses.length, text: sentence });
  }
}

/** RichText 한 덩어리의 읽기 어려운 곳 — 문단 · 목록 항목 · 팁 박스만 본다 (코드 · 표 · 그림 · 소제목은 제외) */
export function readabilityIssues(text: string): ReadabilityIssue[] {
  const out: ReadabilityIssue[] = [];
  for (const b of parseMarkdown(text)) {
    if (b.type === 'paragraph' || b.type === 'quote') checkUnit(b.lines.map(plain).join(' '), 'paragraph', out);
    else if (b.type === 'bullet') b.items.forEach((spans) => checkUnit(plain(spans), 'item', out));
    else if (b.type === 'ordered') b.items.forEach((item) => checkUnit(plain(item.spans), 'item', out));
  }
  return out;
}

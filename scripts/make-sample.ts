/**
 * 전체 콘텐츠(src/content/data, full)에서 공개 저장소용 샘플(src/content/sample)을 만든다.
 *   npm run content:sync && npm run content:sample
 *
 * 샘플 범위: 알고리즘 토픽마다 개념 첫 단락 + 퀴즈 2문항, 대표 토픽(SAMPLE_PATTERN_TOPICS)의 문제 유형 전체,
 * CS 카테고리마다 퀴즈 2문항 + 카드 1장(대표 카테고리 SAMPLE_LESSONS 는 이론 레슨 + 레슨마다 확인 퀴즈 5문제 — 실전 사례는 대표 사례 1개),
 * 프레임워크마다 개선 패턴 2개 + 리뷰 퀴즈 1개(다른 언어 버전 포함).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { ALGO_TOPICS } from '../src/content/algorithm/topics';
import { CS_CATEGORIES } from '../src/content/cs/categories';
import { REVIEW_FRAMEWORKS } from '../src/content/review/frameworks';
import type {
  AlgoPattern,
  AlgoTopicContent,
  CaseGuide,
  CsCategoryContent,
  ReviewFrameworkContent,
  ReviewVariantContent,
} from '../src/content/types';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'src', 'content', 'data');
const SAMPLE = join(ROOT, 'src', 'content', 'sample');

/** CS 이론 레슨을 샘플에 싣는 대표 카테고리와 레슨 수 (백엔드 · 프론트엔드 하나씩 전체, 실전 사례는 대표 사례 1개) */
const SAMPLE_LESSONS: Record<string, number> = { os: Infinity, react: Infinity, 'case-traffic': 1 };

/** 문제 유형 · 구현 예제를 샘플에 싣는 대표 토픽 */
const SAMPLE_PATTERN_TOPICS = ['binary-search', 'bfs-dfs'];

/** 샘플에 싣는 레슨 확인 퀴즈 — 난이도마다 앞에서부터 기초 2 · 중급 2 · 심화 1, 모자라면 나머지로 5문제 */
function sampleLessonCheck<T extends { difficulty: number }>(linked: T[]): T[] {
  const picked = ([1, 2, 3] as const).flatMap((d, i) => linked.filter((q) => q.difficulty === d).slice(0, [2, 2, 1][i]));
  return [...picked, ...linked.filter((q) => !picked.includes(q))].slice(0, 5);
}

const HEADER = '// 공개 저장소용 샘플 콘텐츠 — `npm run content:sample` 로 생성. 전체 콘텐츠는 비공개 저장소에 있습니다.';

/** 원본 소스와 비슷한 모양의 TS 리터럴로 직렬화한다 (여러 줄 문자열은 템플릿 리터럴) */
function literal(v: unknown, indent = ''): string {
  const next = `${indent}  `;
  if (typeof v === 'string') {
    if (v.includes('\n')) return '`' + v.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`';
    return `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  }
  if (typeof v === 'number' || typeof v === 'boolean' || v === null) return String(v);
  if (Array.isArray(v)) {
    if (v.length === 0) return '[]';
    return `[\n${v.map((x) => `${next}${literal(x, next)},`).join('\n')}\n${indent}]`;
  }
  if (typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
    if (entries.length === 0) return '{}';
    const key = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`);
    // 동작 따라가기(trace)는 숫자 배열 · 작은 객체가 많아, 한 줄에 들어가는 것은 한 줄로 쓴다
    return `{\n${entries.map(([k, x]) => `${next}${key(k)}: ${k === 'trace' ? compact(x, next) : literal(x, next)},`).join('\n')}\n${indent}}`;
  }
  throw new Error(`직렬화할 수 없는 값: ${typeof v}`);
}

const KEY = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`);

/** 한 줄로 쓴 리터럴 — 여러 줄 문자열이 있거나 너무 길면 null */
function oneLine(v: unknown, max = 110): string | null {
  let out: string | null;
  if (typeof v === 'string') out = v.includes('\n') ? null : literal(v);
  else if (typeof v === 'number' || typeof v === 'boolean' || v === null) out = String(v);
  else if (Array.isArray(v)) {
    const items = v.map((x) => oneLine(x, max));
    out = items.some((x) => x === null) ? null : `[${items.join(', ')}]`;
  } else if (typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
    const items = entries.map(([k, x]) => [k, oneLine(x, max)] as const);
    out = items.some(([, x]) => x === null) ? null : items.length ? `{ ${items.map(([k, x]) => `${KEY(k)}: ${x}`).join(', ')} }` : '{}';
  } else out = null;
  return out !== null && out.length <= max ? out : null;
}

/** literal 과 같되, 한 줄에 들어가는 배열 · 객체는 한 줄로 */
function compact(v: unknown, indent = ''): string {
  const inline = oneLine(v);
  if (inline !== null) return inline;
  const next = `${indent}  `;
  if (Array.isArray(v)) return `[\n${v.map((x) => `${next}${compact(x, next)},`).join('\n')}\n${indent}]`;
  if (v && typeof v === 'object') {
    const entries = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
    return `{\n${entries.map(([k, x]) => `${next}${KEY(k)}: ${compact(x, next)},`).join('\n')}\n${indent}}`;
  }
  return literal(v, indent);
}

function writeModule(file: string, typeName: string, value: unknown, annotation = typeName) {
  mkdirSync(dirname(file), { recursive: true });
  const body = [
    HEADER,
    `import type { ${typeName} } from '@/content/types';`,
    '',
    `const content: ${annotation} = ${literal(value)};`,
    '',
    'export default content;',
    '',
  ].join('\n');
  writeFileSync(file, body);
}

async function load<T>(file: string): Promise<T> {
  return ((await import(pathToFileURL(file).href)) as { default: T }).default;
}

/** 개념 정리의 첫 번째 '###' 단락만 남긴다 */
function firstSection(primer: string): string {
  const idx = primer.indexOf('\n### ', primer.indexOf('### ') + 4);
  return (idx > 0 ? primer.slice(0, idx) : primer).trimEnd();
}

async function main() {
  if (!existsSync(join(DATA, '.source')) || readFileSync(join(DATA, '.source'), 'utf8').trim() !== 'full') {
    console.error('✗ src/content/data 가 전체 콘텐츠가 아닙니다. 먼저 `npm run content:sync` 를 실행하세요.');
    process.exit(1);
  }
  rmSync(SAMPLE, { recursive: true, force: true });

  const sampleQuizIds = new Set<string>();
  for (const topic of ALGO_TOPICS) {
    const c = await load<AlgoTopicContent>(join(DATA, 'algorithm', 'quiz', `${topic.id}.ts`));
    const questions = c.questions.slice(0, 2);
    questions.forEach((q) => sampleQuizIds.add(q.id));
    writeModule(join(SAMPLE, 'algorithm', 'quiz', `${topic.id}.ts`), 'AlgoTopicContent', {
      primer: firstSection(c.primer),
      questions,
    });
  }

  const patternDir = join(DATA, 'algorithm', 'patterns');
  let patternCount = 0;
  mkdirSync(join(SAMPLE, 'algorithm', 'patterns'), { recursive: true });
  for (const f of readdirSync(patternDir).filter((x) => x.endsWith('.ts') && x !== 'index.ts').sort()) {
    const p = await load<AlgoPattern>(join(patternDir, f));
    if (!SAMPLE_PATTERN_TOPICS.includes(p.topicId)) continue;
    // 샘플에 없는 퀴즈는 연결하지 않는다
    const quizIds = p.quizIds?.filter((id) => sampleQuizIds.has(id));
    writeModule(join(SAMPLE, 'algorithm', 'patterns', f), 'AlgoPattern', { ...p, quizIds: quizIds?.length ? quizIds : undefined });
    patternCount++;
  }

  const guideIds = new Set<string>();
  for (const cat of CS_CATEGORIES) {
    const c = await load<CsCategoryContent>(join(DATA, 'cs', `${cat.id}.ts`));
    // 대표 카테고리는 이론 레슨 전체 + 레슨마다 확인 퀴즈 5문제(기초 2 · 중급 2 · 심화 1, 모자라면 다른 난이도),
    // 나머지는 레슨 없이 퀴즈 연결을 뗀다
    const lessons = (c.lessons ?? []).slice(0, SAMPLE_LESSONS[cat.id] ?? 0);
    const lessonIds = new Set(lessons.map((l) => l.id));
    const linked = lessons.flatMap((l) => sampleLessonCheck(c.quiz.filter((q) => q.lessonId === l.id)));
    const quiz = [...new Map([...c.quiz.slice(0, 2), ...linked].map((q) => [q.id, q])).values()].map((q) =>
      q.lessonId && !lessonIds.has(q.lessonId) ? { ...q, lessonId: undefined } : q,
    );
    writeModule(join(SAMPLE, 'cs', `${cat.id}.ts`), 'CsCategoryContent', {
      lessons: lessons.length ? lessons : undefined,
      quiz,
      cards: c.cards.slice(0, 1),
    });
    for (const l of lessons) for (const f of l.improvement?.fixes ?? []) if (f.guide) guideIds.add(f.guide);
  }
  // 실전 사례 공통 개선 방향 — 샘플 레슨이 가리키는 것만
  const guides = await load<CaseGuide[]>(join(DATA, 'cs', 'case-guides.ts'));
  writeModule(join(SAMPLE, 'cs', 'case-guides.ts'), 'CaseGuide', guides.filter((g) => guideIds.has(g.id)), 'CaseGuide[]');

  for (const fw of REVIEW_FRAMEWORKS) {
    const c = await load<ReviewFrameworkContent>(join(DATA, 'review', `${fw.id}.ts`));
    const patterns = c.patterns.slice(0, 2);
    const challenges = c.challenges.slice(0, 1);
    writeModule(join(SAMPLE, 'review', `${fw.id}.ts`), 'ReviewFrameworkContent', { patterns, challenges });
    for (const lang of fw.variants ?? []) {
      const v = await load<ReviewVariantContent>(join(DATA, 'review', `${fw.id}-${lang}.ts`));
      const pick = <T>(all: Record<string, T>, ids: string[]) =>
        Object.fromEntries(ids.filter((id) => all[id]).map((id) => [id, all[id]]));
      writeModule(join(SAMPLE, 'review', `${fw.id}-${lang}.ts`), 'ReviewVariantContent', {
        language: lang,
        patterns: pick(v.patterns, patterns.map((p) => p.id)),
        challenges: pick(v.challenges, challenges.map((ch) => ch.id)),
      });
    }
  }

  console.log(
    `✓ 샘플 생성: 알고리즘 토픽 ${ALGO_TOPICS.length} · 문제 유형 ${patternCount} (${SAMPLE_PATTERN_TOPICS.join(', ')}) · CS ${CS_CATEGORIES.length} · 리뷰 ${REVIEW_FRAMEWORKS.length}`,
  );
}

void main();

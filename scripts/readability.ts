/**
 * 읽기 쉬운 글 점검 (docs/CONTENT_GUIDE.md 1-1) — 한 번에 읽히지 않는 문장 · 문단 · 괄호 풀이를 찾아 준다.
 *
 *   npx tsx scripts/readability.ts                       # 전체 요약 (파일별 건수)
 *   npx tsx scripts/readability.ts --only network        # 그 파일의 문제 구간을 모두 보여 준다 (CS 카테고리 · 알고리즘 토픽/유형 · 프레임워크 id)
 *   npx tsx scripts/readability.ts --only os,network --kind sentence,paren
 *
 * 콘텐츠 폴더는 src/content/data (npm run content:sync), TJ_CONTENT_DATA 로 비공개 콘텐츠 폴더를 직접 지정할 수 있다.
 */
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { ALGO_TOPICS } from '../src/content/algorithm/topics';
import { CS_CATEGORIES } from '../src/content/cs/categories';
import { REVIEW_FRAMEWORKS } from '../src/content/review/frameworks';
import type { AlgoPattern, AlgoTopicContent, CaseGuide, CsCategoryContent, FollowUp, QuizQuestion, ReviewFrameworkContent, ReviewVariantContent } from '../src/content/types';
import { READABILITY, READABILITY_LABEL, readabilityIssues, type ReadabilityIssue, type ReadabilityKind } from '../src/lib/readability';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = process.env.TJ_CONTENT_DATA ? resolve(process.env.TJ_CONTENT_DATA) : join(ROOT, 'src', 'content', 'data');
const argv = process.argv.slice(2);
const option = (name: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const ONLY = option('only')?.split(',').filter(Boolean);
const KINDS = option('kind')?.split(',') as ReadabilityKind[] | undefined;

async function load<T>(file: string): Promise<T | null> {
  if (!existsSync(file)) return null;
  return ((await import(pathToFileURL(file).href)) as { default?: T }).default ?? null;
}

interface Found extends ReadabilityIssue {
  where: string;
}
const KIND_ORDER: ReadabilityKind[] = ['paragraph', 'item', 'sentence', 'parens', 'paren'];

/** 파일 하나의 글 필드들을 점검한다 */
function scan(fields: [where: string, text: string | undefined][]): Found[] {
  return fields.flatMap(([where, text]) => (text ? readabilityIssues(text).map((i) => ({ ...i, where })) : []));
}

function questionFields(q: QuizQuestion): [string, string | undefined][] {
  // 지문(prompt)은 보지 않는다 — 한 문장으로 참 · 거짓을 판단하는 진술, 조건을 괄호로 단 질문이 많아 나누면 문제가 달라진다
  const out: [string, string | undefined][] = [[`${q.id} explanation`, q.explanation]];
  if ('distractors' in q && q.distractors) q.distractors.forEach((d, i) => out.push([`${q.id} distractors[${i}].why`, d.why]));
  for (const [lang, v] of Object.entries(q.variants ?? {})) out.push([`${q.id} variants.${lang}.explanation`, v?.explanation]);
  return out;
}

function followUpFields(id: string, list: FollowUp[] | undefined, prefix = 'followUps'): [string, string | undefined][] {
  return (list ?? []).flatMap((f, i) => [
    [`${id} ${prefix}[${i}].answer`, f.answer] as [string, string],
    ...followUpFields(id, f.followUps as FollowUp[] | undefined, `${prefix}[${i}].followUps`),
  ]);
}

async function collect(): Promise<Map<string, Found[]>> {
  const files = new Map<string, Found[]>();
  const want = (id: string) => !ONLY || ONLY.includes(id);
  for (const cat of CS_CATEGORIES.filter((c) => want(c.id))) {
    const c = await load<CsCategoryContent>(join(CONTENT, 'cs', `${cat.id}.ts`));
    if (!c) continue;
    files.set(
      `cs/${cat.id}`,
      scan([
        ...(c.lessons ?? []).flatMap((l) => [
          [`${l.id} body`, l.body] as [string, string],
          ...l.keyPoints.map((k, i) => [`${l.id} keyPoints[${i}]`, k] as [string, string]),
          ...(l.improvement?.fixes ?? []).map((f, i) => [`${l.id} improvement.fixes[${i}].principle`, f.principle] as [string, string]),
        ]),
        ...c.quiz.flatMap(questionFields),
        ...c.cards.flatMap((card) => [[`${card.id} answer`, card.answer] as [string, string], ...followUpFields(card.id, card.followUps)]),
      ]),
    );
  }
  const guideDir = join(CONTENT, 'cs', 'case-guides');
  if (existsSync(guideDir)) {
    for (const f of readdirSync(guideDir).filter((x) => x.endsWith('.ts'))) {
      const id = `case-guides/${f.replace(/\.ts$/, '')}`;
      if (!want(id) && !want('case-guides')) continue;
      const guides = (await load<CaseGuide[]>(join(guideDir, f))) ?? [];
      files.set(`cs/${id}`, scan(guides.flatMap((g): [string, string][] => [[`${g.id} principle`, g.principle], [`${g.id} summary`, g.summary]])));
    }
  }
  for (const t of ALGO_TOPICS.filter((x) => want(x.id))) {
    const c = await load<AlgoTopicContent>(join(CONTENT, 'algorithm', 'quiz', `${t.id}.ts`));
    if (c) files.set(`algorithm/quiz/${t.id}`, scan([[`${t.id} primer`, c.primer], ...c.questions.flatMap(questionFields)]));
  }
  const patternDir = join(CONTENT, 'algorithm', 'patterns');
  for (const f of existsSync(patternDir) ? readdirSync(patternDir).filter((x) => x.endsWith('.ts') && x !== 'index.ts').sort() : []) {
    const id = f.replace(/\.ts$/, '');
    if (ONLY && !ONLY.some((o) => id === o || id.startsWith(`${o}-`))) continue;
    const p = await load<AlgoPattern>(join(patternDir, f));
    if (!p) continue;
    files.set(
      `algorithm/patterns/${id}`,
      scan([
        [`${id} approach`, p.approach],
        [`${id} example.description`, p.example.description],
        ...p.implementations.flatMap((im, i) => [
          [`${id}#${i + 1} summary`, im.summary] as [string, string],
          ...im.keyPoints.map((k, j) => [`${id}#${i + 1} keyPoints[${j}] ${k.title}`, k.explanation] as [string, string]),
        ]),
        ...(p.pitfalls ?? []).map((t, i) => [`${id} pitfalls[${i}]`, t] as [string, string]),
      ]),
    );
  }
  for (const fw of REVIEW_FRAMEWORKS.filter((x) => want(x.id))) {
    const c = await load<ReviewFrameworkContent>(join(CONTENT, 'review', `${fw.id}.ts`));
    if (!c) continue;
    files.set(
      `review/${fw.id}`,
      scan([
        ...c.patterns.flatMap((p): [string, string][] => [[`${p.id} problem`, p.problem], [`${p.id} explanation`, p.explanation]]),
        ...c.challenges.flatMap((ch): [string, string][] => [
          [`${ch.id} context`, ch.context],
          [`${ch.id} summary`, ch.summary],
          ...ch.issues.flatMap((is, i): [string, string][] => [[`${ch.id} issues[${i}].description`, is.description], [`${ch.id} issues[${i}].suggestion`, is.suggestion]]),
        ]),
      ]),
    );
  }
  // 리뷰의 다른 언어 버전 (review/<프레임워크>-<언어>.ts) — 덮어쓴 설명 글만
  for (const fw of REVIEW_FRAMEWORKS.filter((x) => want(x.id))) {
    for (const lang of fw.variants ?? []) {
      const v = await load<ReviewVariantContent>(join(CONTENT, 'review', `${fw.id}-${lang}.ts`));
      if (!v) continue;
      files.set(
        `review/${fw.id}-${lang}`,
        scan([
          ...Object.entries(v.patterns).flatMap(([id, x]): [string, string | undefined][] => [[`${id} problem`, x.problem], [`${id} explanation`, x.explanation]]),
          ...Object.entries(v.challenges).flatMap(([id, x]): [string, string | undefined][] => [
            [`${id} context`, x.context],
            [`${id} summary`, x.summary],
            ...x.issues.flatMap((is, i): [string, string | undefined][] => [[`${id} issues[${i}].description`, is.description], [`${id} issues[${i}].suggestion`, is.suggestion]]),
          ]),
        ]),
      );
    }
  }
  return files;
}

async function main() {
  const files = await collect();
  const total: Record<string, number> = {};
  console.log(
    `읽기 쉬운 글 점검 — 문장 ${READABILITY.sentence}자 · 문단 ${READABILITY.paragraph}자 · 목록 항목 ${READABILITY.item}자 · 괄호 풀이 ${READABILITY.paren}자 초과, 한 문장에 괄호 풀이 ${READABILITY.parens}개 초과\n`,
  );
  for (const [file, found] of files) {
    const list = found.filter((f) => !KINDS || KINDS.includes(f.kind));
    const counts = KIND_ORDER.map((k) => [k, list.filter((f) => f.kind === k).length] as const).filter(([, n]) => n > 0);
    counts.forEach(([k, n]) => (total[k] = (total[k] ?? 0) + n));
    if (!list.length) continue;
    console.log(`${file}: ${counts.map(([k, n]) => `${READABILITY_LABEL[k]} ${n}`).join(' · ')}`);
    if (!ONLY) continue;
    for (const kind of KIND_ORDER) {
      for (const f of list.filter((x) => x.kind === kind)) {
        console.log(`  [${READABILITY_LABEL[kind]} ${f.size}${kind === 'parens' ? '개' : '자'}] ${f.where}\n      ${f.text.length > 260 ? `${f.text.slice(0, 260)}…` : f.text}`);
      }
    }
  }
  const sum = KIND_ORDER.filter((k) => total[k]).map((k) => `${READABILITY_LABEL[k]} ${total[k]}`);
  console.log(`\n합계: ${sum.length ? sum.join(' · ') : '없음'}`);
}

void main();

/**
 * 순수 로직 테스트 (외부 도구 불필요)
 *   npm test
 */
import assert from 'node:assert/strict';

import {
  ALL_ALGO_PATTERNS,
  ALL_LESSONS,
  CASE_GUIDE_MAP,
  CASE_GUIDES,
  CHALLENGE_MAP,
  CS_CATEGORIES,
  CS_CATEGORY_MAP,
  CS_CONTENT,
  FRAMEWORK_LANGUAGE_CATEGORIES,
  GUIDE_USES,
  isCaseCategory,
  LESSON_QUESTION_IDS,
  QUESTION_MAP,
  QUESTION_SOURCE,
  REVIEW_CONTENT,
} from '../src/content';
import { considerationTargets, splitCaseBody } from '../src/content/case';
import type { AlgoTrace, CaseFix, CaseGuide, Considerations, Difficulty, McqChoicesQuestion, McqPoolQuestion, OxQuestion, SolveLanguage } from '../src/content/types';
import { backupFileName, createBackup, describeBackup, parseBackup } from '../src/features/progress/backup';
import { arrangeMcq, correctChoiceText, presentMcq, shuffledOrder } from '../src/features/progress/choices';
import { resolveQuestionVariant } from '../src/features/progress/code-variant';
import {
  courseCodeLanguages,
  courseKey,
  csCategoriesForCourse,
  csQuestionGroupsForCourse,
  defaultQuizCodeLanguage,
  isCategoryInTrack,
  isQuestionForCourse,
  partitionCategoriesForCourse,
  questionScope,
  sideOfDay,
  solveLanguagesFor,
  type Course,
} from '../src/features/progress/course';
import { composeDailyQuiz, dailyQuizQuota, type DailyQuizInput } from '../src/features/progress/daily-quiz';
import {
  arrangeLessonCheck,
  categoryLessons,
  isLessonUnderstood,
  LESSON_CHECK_COUNT,
  lessonStatus,
  nextLessonCandidates,
  pickLessonCheck,
  type LessonRecord,
} from '../src/features/progress/lessons';
import { migrateProgress } from '../src/features/progress/migrate';
import { dailyQuestionIds, quizUpToDate, trackSummary, type DailyPlan } from '../src/features/progress/selectors';
import { useProgress, type ProgressData, type ProgressState } from '../src/features/progress/store';
import { computeBestStreak, computeStreak, dayKey, seededRandom } from '../src/lib/date';
import { diffLines, diffStats } from '../src/lib/diff';
import { highlightLines } from '../src/lib/highlight';
import { resultsMatch } from './lib/harness/compare';
import { parseHarnessOutput } from './lib/harness/protocol';
import {
  describeDiagram,
  parseDiagram,
  sequenceSpan,
  sequenceTextBand,
  timelineTicks,
  treeLinks,
  treeRow,
  validateDiagram,
  walkAnchorRow,
  walkExpand,
  walkLevels,
  walkStepFor,
  walkTargets,
  type Diagram,
  type FlowDiagram,
  type SequenceDiagram,
  type TimelineDiagram,
  type TreeDiagram,
} from '../src/lib/diagram';
import { parseInline, parseMarkdown } from '../src/lib/markdown';
import { parentheticals, READABILITY, readabilityIssues, splitSentences } from '../src/lib/readability';
import { codeExcerpt, maxPointerStack, pointersAt, resolveTraceViews, toneOf, traceLines, usesEndSlot, validateTrace } from '../src/lib/trace';
import { staticPages } from './lib/prerender';

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.error(`  ✗ ${name}`);
    throw e;
  }
}

console.log('markdown');
test('인라인: 굵게와 코드, 코드 안의 ** 는 굵게가 아님', () => {
  assert.deepEqual(parseInline('**O(n)**이고 `a**b` 다'), [
    { text: 'O(n)', bold: true },
    { text: '이고 ' },
    { text: 'a**b', code: true },
    { text: ' 다' },
  ]);
});
test('블록: 제목 · 목록 · 팁 · 코드 · 표', () => {
  const blocks = parseMarkdown(
    '### 제목\n문단 1\n이어짐\n\n- a\n- b\n\n1. 하나\n2. 둘\n\n> 팁\n\n```python\nx = 1\n```\n\n| A | B |\n|---|---|\n| 1 | `x|y` |',
  );
  assert.deepEqual(
    blocks.map((b) => b.type),
    ['heading', 'paragraph', 'bullet', 'ordered', 'quote', 'code', 'table'],
  );
  const table = blocks[6] as Extract<(typeof blocks)[number], { type: 'table' }>;
  assert.equal(table.rows[0][1][0].text, 'x|y');
  const code = blocks[5] as Extract<(typeof blocks)[number], { type: 'code' }>;
  assert.equal(code.lang, 'python');
  assert.equal(code.code, 'x = 1');
});

console.log('diff');
test('줄 단위 diff', () => {
  const lines = diffLines('a\nb\nc', 'a\nB\nc\nd');
  assert.deepEqual(
    lines.map((l) => l.type),
    ['same', 'del', 'add', 'same', 'add'],
  );
  assert.deepEqual(diffStats(lines), { added: 2, removed: 1 });
});

console.log('compare');
test('exact / unordered / float', () => {
  assert.equal(resultsMatch([1, 2], [1, 2]), true);
  assert.equal(resultsMatch([1, 2], [2, 1]), false);
  assert.equal(resultsMatch([1, 2], [2, 1], 'unordered'), true);
  assert.equal(resultsMatch(0.1 + 0.2, 0.3, 'float'), true);
  assert.equal(resultsMatch(0.1 + 0.2, 0.3), false);
  assert.equal(resultsMatch([[1], [2]], [[1], [2]]), true);
  assert.equal(resultsMatch(true, 1), false);
});

console.log('protocol');
test('케이스별 출력 분리 · 비정상 종료 감지', () => {
  const out = '@@TJ:BEGIN:0\nhello\n\n@@TJ:END:0:OK:1.50:[1,2]\n@@TJ:BEGIN:1\nno newline@@TJ:END:1:ERR:0.10:"boom"\n@@TJ:BEGIN:2\npartial';
  const r = parseHarnessOutput(out);
  assert.equal(r.outputs.length, 2);
  assert.deepEqual(r.outputs[0], { index: 0, ok: true, value: [1, 2], stdout: 'hello\n', timeMs: 1.5 });
  assert.equal(r.outputs[1].ok, false);
  assert.equal(r.outputs[1].stdout, 'no newline');
  assert.equal(r.crashedIndex, 2);
  assert.equal(r.crashedStdout, 'partial');
});

console.log('highlight');
test('키워드 · 문자열 · 주석 · 여러 줄 토큰', () => {
  const lines = highlightLines('def f():\n    """doc\n    string"""\n    return "x"  # c', 'python');
  assert.equal(lines.length, 4);
  assert.equal(lines[0][0].kind, 'keyword');
  assert.ok(lines[2].some((t) => t.kind === 'string'));
  assert.ok(lines[3].some((t) => t.kind === 'comment'));
});

test('JSX · Vue 템플릿 · CSS 속성', () => {
  const kinds = (code: string, lang: string) => highlightLines(code, lang).flat().filter((t) => t.kind !== 'plain');
  const tsx = kinds('const a = useState<number>(0);\nreturn <Item key={id} className="x" />;', 'tsx');
  assert.ok(tsx.some((t) => t.kind === 'type' && t.text === 'Item'));
  assert.ok(tsx.some((t) => t.kind === 'annotation' && t.text === 'className'));
  assert.ok(!tsx.some((t) => t.kind === 'keyword' && t.text === 'number')); // 제네릭은 태그가 아니다
  const vue = kinds('<script setup lang="ts">\nconst n = ref(0);\n</script>\n<template>\n  <p v-if="ok" @click="n++">{{ n }}</p>\n</template>\n<style>\n.a { color: red; }\n</style>', 'vue');
  assert.ok(vue.some((t) => t.kind === 'keyword' && t.text === 'const'));
  assert.ok(vue.some((t) => t.kind === 'annotation' && t.text === 'v-if'));
  assert.ok(vue.some((t) => t.kind === 'annotation' && t.text === '@click'));
  assert.ok(vue.some((t) => t.kind === 'type' && t.text === 'color'));
  assert.ok(kinds('name: app', 'yaml').some((t) => t.kind === 'type' && t.text === 'name'));
});

console.log('backup');
test('학습 기록 백업 만들기 · 읽기', () => {
  const progress: ProgressData = {
    profile: {
      nickname: '점프',
      goal: 'new',
      language: 'kotlin',
      track: 'fullstack',
      framework: 'spring',
      frontendFramework: 'vue',
      dailyGoal: 10,
      onboarded: true,
    },
    settings: { theme: 'dark', haptics: true, reviewLanguage: { spring: 'kotlin' } },
    quiz: { q1: { attempts: 2, correct: 1, last: true, lastAt: 1 } },
    cards: {},
    problems: { p1: { solved: true, language: 'kotlin', bestPassed: 3, total: 3, submissions: 1, lastAt: 1 } },
    patterns: {},
    challenges: {},
    algoPatterns: { 'binary-search-lower-bound': 1 },
    lessons: { 'cs-os-l01': { startedAt: 1, readAt: 2, completedAt: 3, correct: 2, total: 3, lastAt: 3 } },
    bookmarks: {},
    activity: { '2026-10-09': 3, '2026-10-10': 1 },
    daily: null,
  } as ProgressData;
  const now = new Date(2026, 9, 10, 9, 0);
  const file = createBackup(progress, now);
  const parsed = parseBackup(JSON.stringify(file));
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.backup.progress, progress);
  assert.equal(parsed.backup.drafts, undefined);
  // 이전 버전 백업(작성 중인 코드 포함)도 읽을 수 있다
  const old = { ...file, drafts: { drafts: { 'p1:kotlin': 'class Solution {}' }, lastLanguage: { p1: 'kotlin' } } };
  assert.ok(parseBackup(JSON.stringify(old)).ok);
  assert.equal(backupFileName(now), 'to-jump-backup-2026-10-10.json');
  assert.match(describeBackup(parsed.backup), /학습한 날 2일 · 퀴즈 1문항 · 알고리즘 유형 1개 · CS 이론 1개/);
});
test('잘못된 백업 파일은 거절', () => {
  const ok = { app: 'to-jump-programmer', format: 1, exportedAt: '', progress: { profile: {}, settings: {} } };
  const reject = (v: unknown) => assert.equal(parseBackup(typeof v === 'string' ? v : JSON.stringify(v)).ok, false);
  assert.equal(parseBackup(JSON.stringify(ok)).ok, true);
  reject('not json');
  reject({ ...ok, app: 'other-app' });
  reject({ ...ok, format: 99 });
  reject({ ...ok, progress: { settings: {} } });
  reject({ ...ok, progress: { ...ok.progress, quiz: [] } });
  reject({ ...ok, progress: { ...ok.progress, algoPatterns: 'x' } });
  reject({ ...ok, progress: { ...ok.progress, daily: 'x' } });
  reject({ ...ok, drafts: { drafts: { a: 1 }, lastLanguage: {} } });
});

console.log('daily quiz');
const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);
const compose = (input: Partial<DailyQuizInput> & { goal: number }) =>
  composeDailyQuiz({ wrong: [], cs: [ids('c', 40)], algo: ids('a', 40), seen: () => false, random: seededRandom(7), ...input });
test('하루 목표를 틀린 문제 : CS : 알고리즘 = 2 : 4 : 2 로 나눔', () => {
  assert.deepEqual(dailyQuizQuota(5), { wrong: 1, cs: 3, algo: 1 });
  assert.deepEqual(dailyQuizQuota(8), { wrong: 2, cs: 4, algo: 2 }); // 예전 고정 구성
  assert.deepEqual(dailyQuizQuota(10), { wrong: 2, cs: 5, algo: 3 });
  assert.deepEqual(dailyQuizQuota(20), { wrong: 5, cs: 10, algo: 5 });
  assert.deepEqual(dailyQuizQuota(30), { wrong: 7, cs: 15, algo: 8 });
});
test('목표 5 · 10 · 20 · 30 만큼 출제, 영역별 몫 · 틀린 문제 먼저', () => {
  const wrong = ['c39', 'a39', 'c38', 'a38', 'c37', 'a37', 'c36', 'a36'];
  const seen = (id: string) => wrong.includes(id);
  for (const goal of [5, 10, 20, 30]) {
    const quota = dailyQuizQuota(goal);
    const quiz = compose({ goal, wrong, seen });
    assert.equal(quiz.length, goal);
    assert.equal(new Set(quiz).size, goal);
    assert.deepEqual(quiz.slice(0, quota.wrong), wrong.slice(0, quota.wrong));
    const fresh = quiz.slice(quota.wrong);
    assert.equal(fresh.filter((id) => id.startsWith('c')).length, quota.cs);
    assert.equal(fresh.filter((id) => id.startsWith('a')).length, quota.algo);
    assert.ok(fresh.every((id) => !seen(id))); // 안 본 문제가 충분하면 본 문제는 다시 안 냄
  }
  assert.deepEqual(compose({ goal: 10, wrong, seen }), compose({ goal: 10, wrong, seen })); // 같은 날 · 같은 시드면 같은 구성
});
test('후보가 모자라면 다른 영역에서 채우고, 전체보다 많으면 있는 만큼만', () => {
  const quiz = compose({ goal: 10, cs: [ids('c', 2)] });
  assert.equal(quiz.length, 10);
  assert.equal(quiz.filter((id) => id.startsWith('c')).length, 2);
  // 틀린 문제가 없으면 그 몫도 새 문제로
  assert.equal(compose({ goal: 20 }).length, 20);
  // 안 본 문제를 다 쓰면 이미 푼 문제로 채움
  const seenAll = compose({ goal: 10, cs: [ids('c', 3)], algo: ids('a', 3), seen: (id) => id.endsWith('0') });
  assert.equal(seenAll.length, 6);
  assert.ok(seenAll.slice(-2).every((id) => id.endsWith('0')));
  assert.equal(compose({ goal: 30, cs: [ids('c', 4)], algo: ids('a', 3) }).length, 7);
  assert.deepEqual(compose({ goal: 10, cs: [], algo: [] }), []);
});
test('목표를 바꿔도 오늘 이미 푼 문제는 남김', () => {
  const keep = ['c1', 'a1', 'c2'];
  const wrong = ['c39', 'a39', 'c38', 'a38', 'c37'];
  const quiz = compose({ goal: 20, keep, wrong, seen: (id) => keep.includes(id) || wrong.includes(id) });
  assert.equal(quiz.length, 20);
  assert.deepEqual(quiz.slice(0, 3), keep);
  assert.deepEqual(quiz.slice(3, 8), wrong);
  // 남긴 문제도 영역 몫(CS 10 · 알고리즘 5)에 포함
  assert.equal(quiz.slice(8).filter((id) => id.startsWith('c')).length, 8);
  assert.equal(quiz.slice(8).filter((id) => id.startsWith('a')).length, 4);
  // 목표를 줄이면 앞에서부터 목표 수만큼
  assert.deepEqual(compose({ goal: 5, keep: ids('c', 8) }), ids('c', 5));
});
test('풀스택은 CS 후보 묶음을 번갈아 골라 한쪽으로 쏠리지 않음', () => {
  for (const seed of [1, 2, 3, 4]) {
    const quiz = composeDailyQuiz({
      goal: 20,
      wrong: ids('w', 5),
      cs: [ids('b', 30), ids('f', 30), ids('x', 30)],
      algo: ids('a', 30),
      seen: (id) => id.startsWith('w'),
      random: seededRandom(seed),
    });
    const count = (p: string) => quiz.filter((id) => id.startsWith(p)).length;
    assert.equal(count('b') + count('f') + count('x'), 10);
    assert.ok(Math.max(count('b'), count('f'), count('x')) - Math.min(count('b'), count('f'), count('x')) <= 1);
  }
  // 한 묶음이 모자라면 다른 묶음에서 채운다 (CS 몫 5 + 틀린 문제가 없어 남는 2)
  const short = composeDailyQuiz({ goal: 10, wrong: [], cs: [ids('b', 1), ids('f', 30)], algo: ids('a', 30), seen: () => false, random: seededRandom(1) });
  assert.equal(short.filter((id) => id.startsWith('b')).length, 1);
  assert.equal(short.filter((id) => id.startsWith('f')).length, 6);
});

console.log('code variants');
const pool = (texts: string[]) => texts.map((text) => ({ text, why: '그 출력이 아닙니다.' }));
const outputQ: McqPoolQuestion = {
  id: 'algo-test-q01',
  categoryId: 'test',
  type: 'mcq',
  difficulty: 1,
  prompt: '다음 코드의 출력 결과는?',
  tags: ['output'],
  code: { language: 'python', source: 'print(1 == 1)' },
  output: 'True',
  correct: '`True`',
  distractors: pool(['`False`', '`1`', '`None`', '`true`', '오류가 난다']),
  explanation: '비교 결과는 불리언입니다.',
  variants: {
    java: {
      code: { language: 'java', source: 'System.out.println(1 == 1);' },
      output: 'true',
      correct: '`true`',
      distractors: pool(['`false`', '`1`', '`null`', '`True`', '컴파일 에러']),
      explanation: 'Java 의 불리언은 소문자로 찍힙니다.',
    },
    javascript: { code: { language: 'javascript', source: 'console.log(1 === 1)' }, output: 'true' },
  },
};
test('출력 맞추기: 고른 언어 버전으로 코드 · 보기 · 해설을 바꾸고, 없으면 대표 언어로', () => {
  const py = resolveQuestionVariant(outputQ, 'python');
  assert.equal(py.question, outputQ); // 대표 언어와 같으면 그대로
  assert.equal(py.fallback, false);
  assert.deepEqual(py.languages, ['python', 'javascript', 'java']);
  const java = resolveQuestionVariant(outputQ, 'java');
  assert.equal(java.language, 'java');
  assert.equal(java.question.id, outputQ.id); // 기록 · 오답노트는 같은 문제
  assert.equal(java.question.code?.language, 'java');
  assert.equal(correctChoiceText(java.question as McqPoolQuestion), '`true`');
  assert.equal(java.question.explanation, 'Java 의 불리언은 소문자로 찍힙니다.');
  assert.equal(java.question.prompt, outputQ.prompt); // 덮어쓰지 않은 필드는 그대로
  const kotlin = resolveQuestionVariant(outputQ, 'kotlin');
  assert.equal(kotlin.question, outputQ); // 그 언어 버전이 없으면 대표 언어로, 안내 표시
  assert.equal(kotlin.fallback, true);
  assert.equal(kotlin.language, 'python');
  // 코드가 없거나 TypeScript 처럼 4개 언어 밖의 코드면 언어를 바꾸지 않는다
  const ts = resolveQuestionVariant({ ...outputQ, code: { language: 'typescript', source: 'let a: number = 1' } }, 'java');
  assert.equal(ts.language, undefined);
  assert.equal(ts.fallback, false);
  assert.deepEqual(ts.languages, []);
  assert.equal(resolveQuestionVariant({ ...outputQ, code: undefined }, 'java').language, undefined);
});
test('출력 맞추기: 보기를 덮어쓴 언어 버전만 보기 구성이 따로, 같은 언어로 보는 동안은 그대로', () => {
  const js = resolveQuestionVariant(outputQ, 'javascript'); // 코드만 바꿈 — 보기 구성이 대표 언어와 같다
  assert.equal(js.shuffleKey, outputQ.id);
  assert.deepEqual(presentMcq(js.question as McqPoolQuestion, 2, js.shuffleKey), presentMcq(outputQ, 2));
  const java = resolveQuestionVariant(outputQ, 'java');
  assert.notEqual(java.shuffleKey, outputQ.id);
  const shown = presentMcq(java.question as McqPoolQuestion, 1, java.shuffleKey);
  assert.deepEqual(presentMcq(java.question as McqPoolQuestion, 1, java.shuffleKey), shown);
  assert.equal(shown.choices[shown.answer].text, '`true`');
  // 고정 보기 · O/X 문제도 덮어쓴 정답을 쓴다
  const choices: McqChoicesQuestion = {
    ...outputQ,
    correct: undefined,
    distractors: undefined,
    choices: ['`1`', '`0.5`'],
    answer: 1,
    variants: { java: { code: { language: 'java', source: 'System.out.println(1 / 2);' }, output: '0', choices: ['`0`', '`0.5`'], answer: 0 } },
  };
  const javaChoices = resolveQuestionVariant(choices, 'java').question as McqChoicesQuestion;
  assert.equal(correctChoiceText(javaChoices), '`0`');
  const ox: OxQuestion = {
    ...outputQ,
    type: 'ox',
    answer: true,
    correct: undefined,
    distractors: undefined,
    variants: { java: { code: { language: 'java', source: 'System.out.println(1 / 2);' }, output: '0', answer: false } },
  } as OxQuestion;
  assert.equal((resolveQuestionVariant(ox, 'java').question as OxQuestion).answer, false);
});
test('출력 맞추기: 코스별 기본 코드 언어', () => {
  const course = (c: Partial<Course>): Course => ({ track: 'backend', framework: 'spring', frontendFramework: 'react', ...c });
  assert.equal(defaultQuizCodeLanguage(course({ language: 'python' })), 'java');
  assert.equal(defaultQuizCodeLanguage(course({ language: 'kotlin' })), 'kotlin'); // Spring + Kotlin 으로 코딩 테스트
  assert.equal(defaultQuizCodeLanguage(course({ framework: 'django' })), 'python');
  assert.equal(defaultQuizCodeLanguage(course({ framework: 'nest' })), 'javascript');
  assert.equal(defaultQuizCodeLanguage(course({ track: 'frontend', frontendFramework: 'vue', language: 'java' })), 'javascript');
  assert.equal(defaultQuizCodeLanguage(course({ track: 'fullstack', framework: 'django', frontendFramework: 'react' })), 'python'); // 풀스택은 백엔드 언어
});
test('출력 맞추기: 내 언어 버전이 있는 알고리즘 코드 문제는 오늘의 퀴즈 범위에 들어간다', () => {
  const java: Course = { track: 'backend', framework: 'spring', frontendFramework: 'react', language: 'java' };
  const scope = questionScope(java);
  const variantIds = Object.values(QUESTION_MAP)
    .filter((q) => QUESTION_SOURCE[q.id] === 'algo' && q.code && !scope.codeLanguages.has(q.code.language) && q.variants)
    .map((q) => q.id);
  for (const id of variantIds) {
    const q = QUESTION_MAP[id];
    const inJava = Object.keys(q.variants ?? {}).some((l) => l === 'java' || l === 'kotlin');
    assert.equal(isQuestionForCourse(id, java, scope), inJava, id);
  }
});

console.log('review');
test('개선 패턴 · 리뷰 퀴즈 목록은 쉬운 것부터', () => {
  for (const { patterns, challenges } of Object.values(REVIEW_CONTENT)) {
    for (const list of [patterns, challenges]) {
      const levels = list.map((item) => item.difficulty);
      assert.deepEqual(levels, [...levels].sort((a, b) => a - b));
    }
  }
});

console.log('course');
const course = (track: Course['track'], framework: Course['framework'] = 'spring', frontendFramework: Course['frontendFramework'] = 'react'): Course => ({
  track,
  framework,
  frontendFramework,
});
const catIds = (c: Course) => csCategoriesForCourse(c).map((cat) => cat.id);
test('언어 · 프레임워크 매핑은 실제 카테고리만, 모든 언어 카테고리는 어느 프레임워크에선가 출제', () => {
  const languageIds = CS_CATEGORIES.filter((c) => c.group === 'language').map((c) => c.id);
  for (const list of Object.values(FRAMEWORK_LANGUAGE_CATEGORIES)) assert.ok(list.every((id) => languageIds.includes(id)));
  assert.deepEqual([...new Set(Object.values(FRAMEWORK_LANGUAGE_CATEGORIES).flat())].sort(), [...languageIds].sort());
  // 프레임워크 카테고리는 프레임워크와 연결되고, 그 프레임워크와 같은 코스
  for (const cat of CS_CATEGORIES.filter((c) => c.group === 'framework')) {
    assert.ok(cat.framework, `${cat.id}: framework 없음`);
  }
  assert.equal(CS_CATEGORY_MAP.react.track, 'frontend');
  assert.equal(CS_CATEGORY_MAP.spring.track, 'backend');
});
test('백엔드 코스: 고른 프레임워크 · 언어만, 프론트엔드 카테고리 제외', () => {
  const ids = catIds(course('backend', 'django'));
  assert.ok(ids.includes('python') && !ids.includes('java') && !ids.includes('javascript'));
  assert.ok(ids.includes('django') && !ids.includes('spring') && !ids.includes('react'));
  assert.ok(ids.includes('database') && ids.includes('os') && !ids.includes('browser'));
});
test('프론트엔드 코스: 프론트엔드 · 공통 카테고리, 백엔드 전용 제외', () => {
  const ids = catIds(course('frontend', 'spring', 'vue'));
  assert.ok(ids.includes('javascript') && ids.includes('vue') && ids.includes('browser') && ids.includes('network'));
  assert.ok(!ids.includes('java') && !ids.includes('spring') && !ids.includes('react') && !ids.includes('database'));
  assert.equal(isCategoryInTrack(CS_CATEGORY_MAP.infra, 'frontend'), false);
  assert.equal(isCategoryInTrack(CS_CATEGORY_MAP.security, 'frontend'), true);
});
test('풀스택 코스: 두 쪽에서 고른 프레임워크 하나씩, CS 후보는 백엔드 · 프론트엔드 · 공통 묶음', () => {
  const c = course('fullstack', 'spring', 'vue');
  const ids = catIds(c);
  assert.ok(ids.includes('java') && ids.includes('javascript') && ids.includes('spring') && ids.includes('vue'));
  assert.ok(!ids.includes('react') && !ids.includes('nestjs') && !ids.includes('python'));
  assert.ok(ids.includes('database') && ids.includes('browser'));
  const groups = csQuestionGroupsForCourse(c);
  assert.ok(groups.length >= 1 && groups.length <= 3);
  assert.equal(csQuestionGroupsForCourse(course('backend')).length, 1);
  const all = groups.flat();
  assert.ok(all.every((id) => isQuestionForCourse(id, c)));
  // 다른 코스의 문제와 알고리즘 문제
  const javaQ = Object.keys(QUESTION_MAP).find((id) => QUESTION_MAP[id].categoryId === 'java');
  if (javaQ) assert.equal(isQuestionForCourse(javaQ, course('frontend')), false);
  const algoQ = Object.keys(QUESTION_MAP).find((id) => QUESTION_SOURCE[id] === 'algo' && !QUESTION_MAP[id].code)!;
  assert.equal(isQuestionForCourse(algoQ, course('frontend')), true);
  assert.equal(isQuestionForCourse('없는-문제', c), false);
});
test('Spring 코스는 Java · Kotlin 언어 문제를 함께 출제', () => {
  const spring = course('backend', 'spring');
  assert.ok(catIds(spring).includes('java') && catIds(spring).includes('kotlin'));
  assert.ok(catIds(course('fullstack', 'spring', 'vue')).includes('kotlin'));
  assert.ok(!catIds(course('backend', 'nest')).includes('kotlin') && !catIds(course('frontend')).includes('kotlin'));
  const groups = csQuestionGroupsForCourse(spring);
  const firstOf = (cat: string) => groups.flat().find((id) => QUESTION_MAP[id].categoryId === cat);
  const javaQ = firstOf('java');
  const kotlinQ = firstOf('kotlin');
  assert.ok(javaQ && kotlinQ);
  // 안 푼 CS 문제가 Java · Kotlin 하나씩뿐이면 오늘의 퀴즈에 둘 다 나온다
  const quiz = composeDailyQuiz({ goal: 10, wrong: [], cs: groups, algo: [], seen: (id) => id !== javaQ && id !== kotlinQ, random: seededRandom(3) });
  assert.ok(quiz.includes(javaQ) && quiz.includes(kotlinQ));
});
test('AI Agent 카테고리는 모든 코스에서 출제', () => {
  for (const c of [course('backend', 'django'), course('frontend', 'spring', 'vue'), course('fullstack')]) {
    assert.ok(catIds(c).includes('ai-agent'));
  }
});
test('실전 사례 카테고리는 코스(track) 범위만 따른다 — 백엔드 · 프론트엔드 · 공통', () => {
  const caseCats = CS_CATEGORIES.filter((c) => c.group === 'case');
  assert.ok(caseCats.length >= 3);
  const backend = catIds(course('backend', 'django'));
  const frontend = catIds(course('frontend', 'spring', 'vue'));
  const fullstack = catIds(course('fullstack', 'nest', 'react'));
  for (const c of caseCats) {
    assert.ok(!c.framework, c.id);
    assert.equal(backend.includes(c.id), c.track !== 'frontend', c.id);
    assert.equal(frontend.includes(c.id), c.track !== 'backend', c.id);
    assert.ok(fullstack.includes(c.id), c.id);
  }
});

console.log('course scope (#23)');
const ALGO_IDS = Object.keys(QUESTION_MAP).filter((id) => QUESTION_SOURCE[id] === 'algo');
const algoWithCode = (lang: string) => ALGO_IDS.find((id) => QUESTION_MAP[id].code?.language === lang);
const sorted = (set: Set<string>) => [...set].sort();
test('알고리즘 코드 문제는 내 언어(코딩 테스트 언어 + 고른 프레임워크의 언어)로 쓴 것만 오늘의 퀴즈 범위', () => {
  assert.deepEqual(sorted(courseCodeLanguages(course('backend', 'spring'))), ['java', 'kotlin']);
  assert.deepEqual(sorted(courseCodeLanguages({ ...course('frontend'), language: 'python' })), ['javascript', 'python', 'typescript']);
  assert.deepEqual(sorted(courseCodeLanguages(course('fullstack', 'django', 'vue'))), ['javascript', 'python', 'typescript']);
  const noCode = ALGO_IDS.find((id) => !QUESTION_MAP[id].code)!;
  for (const c of [course('backend', 'spring'), course('frontend'), course('fullstack', 'django')]) assert.ok(isQuestionForCourse(noCode, c));
  const py = algoWithCode('python');
  if (py) {
    assert.equal(isQuestionForCourse(py, course('backend', 'spring')), false);
    assert.equal(isQuestionForCourse(py, { ...course('backend', 'spring'), language: 'python' }), true);
    assert.equal(isQuestionForCourse(py, course('backend', 'django')), true);
  }
  const java = algoWithCode('java');
  if (java) {
    assert.equal(isQuestionForCourse(java, course('backend', 'spring')), true);
    assert.equal(isQuestionForCourse(java, { ...course('frontend'), language: 'kotlin' }), false);
  }
});

const BACKENDS = ['spring', 'nest', 'django'] as const;
const FRONTENDS = ['react', 'vue'] as const;
const LANGUAGES = ['python', 'java', 'kotlin', 'cpp', 'javascript'] as const;
/** 이슈 #6 · #23 의 기대 동작을 그대로 적은 표 (구현의 매핑과 따로 둔다) */
const EXPECTED_LANGS: Record<string, string[]> = { spring: ['java', 'kotlin'], nest: ['javascript'], django: ['python'], react: ['javascript'], vue: ['javascript'] };
const allCourses = (): Course[] =>
  (['backend', 'frontend', 'fullstack'] as const).flatMap((track) =>
    BACKENDS.flatMap((framework) => FRONTENDS.flatMap((frontendFramework) => LANGUAGES.map((language) => ({ track, framework, frontendFramework, language })))),
  );
const chosenFrameworks = (c: Course) =>
  c.track === 'backend' ? [c.framework] : c.track === 'frontend' ? [c.frontendFramework] : [c.framework, c.frontendFramework];
/** 기대 동작 기준으로 오늘의 퀴즈에 나와도 되는 문제인지 — 안 되면 이유를 돌려준다 */
function outOfScope(id: string, c: Course): string | null {
  const q = QUESTION_MAP[id];
  const fws: string[] = chosenFrameworks(c);
  const langs = new Set(fws.flatMap((f) => EXPECTED_LANGS[f]));
  if (QUESTION_SOURCE[id] === 'cs') {
    const cat = CS_CATEGORY_MAP[q.categoryId];
    if (cat.group === 'language' && !langs.has(cat.id)) return `고르지 않은 언어 ${cat.id}`;
    if (cat.framework && !fws.includes(cat.framework)) return `고르지 않은 프레임워크 ${cat.id}`;
    if (cat.track && c.track !== 'fullstack' && cat.track !== c.track) return `다른 코스 ${cat.id}`;
    return null;
  }
  const lang = q.code?.language;
  if (!lang || !['python', 'java', 'kotlin', 'cpp', 'javascript', 'typescript'].includes(lang)) return null;
  if (c.language) langs.add(c.language);
  // 출력 맞추기 문제는 내 언어 버전이 있으면 그 언어로 보여 줄 수 있다 (#41)
  const ok = langs.has(lang) || (lang === 'typescript' && langs.has('javascript')) || Object.keys(q.variants ?? {}).some((l) => langs.has(l));
  return ok ? null : `다른 언어 코드 ${lang}`;
}
const base = useProgress.getState();
const stateFor = (c: Course, quiz: ProgressState['quiz'] = {}): ProgressState => ({
  ...base,
  quiz,
  profile: { ...base.profile, ...c, nickname: '점프', dailyGoal: 30 },
});
test('오늘의 퀴즈: 코스 × 프레임워크 × 코딩 테스트 언어마다 범위 밖 언어 · 기술 문제 없음 (틀린 문제 몫 포함)', () => {
  // 모든 문제를 한 번씩 틀린 기록 — 예전에 다른 언어 · 프레임워크를 고르고 틀린 문제도 오늘의 퀴즈에는 나오지 않아야 한다
  const allWrong = Object.fromEntries(Object.keys(QUESTION_MAP).map((id, i) => [id, { attempts: 1, correct: 0, last: false, lastAt: i }]));
  for (const c of allCourses()) {
    for (const quiz of [{}, allWrong]) {
      for (const day of [1, 2]) {
        const ids = dailyQuestionIds(stateFor(c, quiz), new Date(2026, 9, day));
        assert.ok(ids.length > 0);
        for (const id of ids) {
          const why = outOfScope(id, c);
          assert.equal(why, null, `${c.track}/${c.framework}/${c.frontendFramework}/${c.language}: ${id} (${why})`);
        }
      }
    }
  }
});
test('면접 CS 탭 · 랜덤 10문제 후보는 오늘의 퀴즈와 같은 범위, 나머지는 접힌 목록으로', () => {
  for (const c of allCourses().filter((x) => x.language === 'python')) {
    const { mine, others } = partitionCategoriesForCourse(c);
    assert.deepEqual(mine.map((cat) => cat.id), catIds(c));
    assert.equal(mine.length + others.length, CS_CATEGORIES.length);
    assert.ok(others.every((cat) => !mine.includes(cat)));
    for (const cat of mine) for (const q of CS_CONTENT[cat.id]?.quiz ?? []) assert.equal(outOfScope(q.id, c), null, q.id);
  }
  // 신고된 사례: Spring 을 골랐는데 Python · Django · NestJS 가 내 코스로 보이던 문제
  const spring = partitionCategoriesForCourse(course('backend', 'spring')).others.map((cat) => cat.id);
  for (const id of ['python', 'django', 'nestjs', 'javascript', 'react']) assert.ok(spring.includes(id), id);
});
test('저장된 오늘의 플랜에 범위 밖 문제가 있으면 다시 만든다', () => {
  const c: Course = { ...course('backend', 'spring'), language: 'java' };
  const state = stateFor(c);
  const plan: DailyPlan = { key: '2026-10-14', goal: 30, course: courseKey(c), questionIds: dailyQuestionIds(state, new Date(2026, 9, 14)) };
  assert.equal(quizUpToDate(plan, state.profile), true);
  const django = CS_CONTENT.django?.quiz[0]?.id;
  if (django) assert.equal(quizUpToDate({ ...plan, questionIds: [...plan.questionIds, django] }, state.profile), false);
  const py = algoWithCode('python');
  if (py) {
    const withPy = { ...plan, questionIds: [...plan.questionIds, py] };
    assert.equal(quizUpToDate(withPy, state.profile), false);
    // 코딩 테스트 언어를 Python 으로 바꾸면 그 문제는 범위 안
    assert.equal(quizUpToDate(withPy, { ...state.profile, language: 'python' }), true);
  }
  assert.equal(quizUpToDate({ ...plan, questionIds: [...plan.questionIds, '없는-문제'] }, state.profile), false);
  assert.equal(quizUpToDate(plan, { ...state.profile, framework: 'django' }), false);
  assert.equal(quizUpToDate(plan, { ...state.profile, dailyGoal: 10 }), false);
});
test('학습 진행 요약의 CS 집계는 오늘의 퀴즈와 같은 범위', () => {
  for (const c of [course('backend', 'spring'), course('frontend', 'spring', 'vue'), course('fullstack', 'nest', 'react')]) {
    const summary = trackSummary(stateFor(c));
    const cats = catIds(c);
    const count = (key: 'quiz' | 'cards' | 'lessons') => cats.reduce((n, id) => n + (CS_CONTENT[id]?.[key]?.length ?? 0), 0);
    assert.equal(summary.cs.quiz.total, count('quiz'));
    assert.equal(summary.cs.cards, count('cards'));
    assert.equal(summary.cs.lessons, count('lessons'));
  }
});
test('풀스택의 오늘의 추천은 날마다 백엔드 · 프론트엔드를 번갈아', () => {
  const d1 = new Date(2026, 9, 13);
  const d2 = new Date(2026, 9, 14);
  assert.notEqual(sideOfDay('fullstack', d1), sideOfDay('fullstack', d2));
  assert.notEqual(sideOfDay('fullstack', d1), sideOfDay('fullstack', d1, 1)); // 리뷰와 면접 질문은 엇갈리게
  assert.equal(sideOfDay('frontend', d1), 'frontend');
  assert.equal(sideOfDay('backend', d2, 1), 'backend');
});
test('코스별 코딩 테스트 언어 순서', () => {
  assert.equal(solveLanguagesFor('frontend')[0], 'javascript');
  assert.equal(solveLanguagesFor('frontend').length, 5);
  assert.equal(solveLanguagesFor('backend')[0], 'python');
});
test('이전 버전 학습 기록 옮기기 (v1 → 백엔드 코스, v2 → 레슨 기록)', () => {
  const old = { profile: { nickname: '점프', framework: 'django', language: 'java' }, quiz: { q1: { attempts: 1 } } };
  const migrated = migrateProgress(old, 1);
  assert.equal(migrated.profile?.track, 'backend');
  assert.equal(migrated.profile?.frontendFramework, 'react');
  assert.equal(migrated.profile?.framework, 'django');
  assert.deepEqual(migrated.quiz, old.quiz);
  assert.deepEqual(migrated.lessons, {}); // v3: 레슨 기록
  const v2 = { profile: { track: 'frontend', frontendFramework: 'vue' } };
  assert.deepEqual(migrateProgress(v2, 2), { ...v2, lessons: {} });
  const current = { ...v2, lessons: { 'cs-os-l01': { startedAt: 1, lastAt: 1 } } };
  assert.deepEqual(migrateProgress(current, 3), current);
});

console.log('lessons');
test('레슨 상태: 안 읽음 → 읽는 중 → 완료, 2/3 이상(5문제면 4개)이면 이해함', () => {
  assert.equal(lessonStatus(undefined), 'new');
  assert.equal(lessonStatus({ startedAt: 1, lastAt: 1 }), 'reading');
  assert.equal(lessonStatus({ startedAt: 1, readAt: 2, lastAt: 2 }), 'reading');
  const done = (correct: number, total: number): LessonRecord => ({ startedAt: 1, completedAt: 3, correct, total, lastAt: 3 });
  assert.equal(lessonStatus(done(0, 3)), 'done');
  assert.equal(isLessonUnderstood(done(2, 3)), true);
  assert.equal(isLessonUnderstood(done(1, 3)), false);
  assert.equal(isLessonUnderstood(done(2, 2)), true);
  assert.equal(isLessonUnderstood(done(4, 5)), true);
  assert.equal(isLessonUnderstood(done(3, 5)), false);
  assert.equal(isLessonUnderstood({ startedAt: 1, lastAt: 1 }), false);
});

/** 난이도 d 문제 n개 — id 는 `d<난이도>-<번호>` */
const qs = (d: Difficulty, n: number) => Array.from({ length: n }, (_, i) => ({ id: `d${d}-${i + 1}`, difficulty: d }));
const levelsOf = (ids: string[]) => ids.map((id) => Number(id[1]));
const none = () => false;
test('확인 퀴즈: 기초 2 · 중급 2 · 심화 1 을 난이도 순으로, 난이도 안에서는 안 푼 문제 먼저', () => {
  const pool = [...qs(3, 3), ...qs(2, 4), ...qs(1, 4)];
  assert.deepEqual(levelsOf(arrangeLessonCheck(pool, none, seededRandom(1))), [1, 1, 2, 2, 3]);
  const seen = new Set(['d1-1', 'd1-2', 'd2-1', 'd2-2', 'd3-1', 'd3-2']);
  const picked = arrangeLessonCheck(pool, (id) => seen.has(id), seededRandom(2));
  assert.ok(picked.every((id) => !seen.has(id))); // 난이도마다 안 푼 문제가 충분하면 그것만
  assert.deepEqual(levelsOf(picked), [1, 1, 2, 2, 3]);
  // 같은 시드는 같은 결과, 모두 풀었어도 5문제
  assert.deepEqual(arrangeLessonCheck(pool, none, seededRandom(7)), arrangeLessonCheck(pool, none, seededRandom(7)));
  assert.equal(arrangeLessonCheck(pool, () => true, seededRandom(3)).length, 5);
});
test('확인 퀴즈: 모자란 난이도는 가까운 난이도로 — 기초가 없으면 중급부터', () => {
  assert.deepEqual(levelsOf(arrangeLessonCheck([...qs(2, 3), ...qs(3, 3)], none, seededRandom(1))), [2, 2, 2, 3, 3]);
  assert.deepEqual(levelsOf(arrangeLessonCheck([...qs(1, 4), ...qs(2, 3)], none, seededRandom(1))), [1, 1, 2, 2, 2]);
  assert.deepEqual(levelsOf(arrangeLessonCheck(qs(3, 6), none, seededRandom(1))), [3, 3, 3, 3, 3]);
  // 5문제보다 적으면 있는 만큼, 순서는 그대로 난이도 순
  assert.deepEqual(levelsOf(arrangeLessonCheck([...qs(3, 1), ...qs(1, 1), ...qs(2, 1)], none, seededRandom(1))), [1, 2, 3]);
  assert.deepEqual(arrangeLessonCheck([], none), []);
});
test('레슨마다 확인 퀴즈 5개 이상(기초 포함)이 연결되고, 레슨의 문제로 5문제를 고름', () => {
  for (const l of ALL_LESSONS) {
    const ids = LESSON_QUESTION_IDS[l.id] ?? [];
    assert.ok(ids.length >= LESSON_CHECK_COUNT, `${l.id}: 확인 퀴즈 부족`);
    assert.ok(ids.some((id) => QUESTION_MAP[id].difficulty === 1), `${l.id}: 기초 문제 없음`);
  }
  const lesson = ALL_LESSONS[0];
  if (!lesson) return;
  const picked = pickLessonCheck(lesson.id, none, seededRandom(3));
  assert.equal(picked.length, LESSON_CHECK_COUNT);
  assert.equal(new Set(picked).size, LESSON_CHECK_COUNT);
  assert.ok(picked.every((id) => QUESTION_MAP[id].lessonId === lesson.id));
  const levels = picked.map((id) => QUESTION_MAP[id].difficulty);
  assert.deepEqual(levels, [...levels].sort());
  assert.equal(levels[0], 1);
});
test('오늘 읽을 레슨: 카테고리마다 다음 레슨, 읽다 만 레슨이 있으면 그것', () => {
  const cat = CS_CATEGORIES.find((c) => categoryLessons(c.id).length >= 2);
  if (!cat) return;
  const [first, second] = categoryLessons(cat.id);
  assert.equal(nextLessonCandidates([cat], {})[0].id, first.id);
  const records: Record<string, LessonRecord> = { [first.id]: { startedAt: 1, completedAt: 2, total: 3, correct: 3, lastAt: 2 } };
  assert.equal(nextLessonCandidates([cat], records)[0].id, second.id);
  const other = CS_CATEGORIES.find((c) => c.id !== cat.id && categoryLessons(c.id).length > 0);
  if (other) {
    const reading = { ...records, [second.id]: { startedAt: 3, lastAt: 3 } };
    assert.deepEqual(nextLessonCandidates([cat, other], reading).map((l) => l.id), [second.id]);
  }
});

console.log('choices (#28)');
const fixedQ: McqChoicesQuestion = {
  id: 't-fixed',
  categoryId: 'os',
  type: 'mcq',
  difficulty: 1,
  prompt: '문제',
  explanation: '해설',
  choices: ['정답', '오답1', '오답2', '오답3'],
  answer: 0,
};
const poolQ: McqPoolQuestion = {
  id: 't-pool',
  categoryId: 'os',
  type: 'mcq',
  difficulty: 1,
  prompt: '문제',
  explanation: '해설',
  correct: '정답',
  distractors: ['가', '나', '다', '라', '마', '바'].map((t) => ({ text: t, why: `${t} 이유` })),
};
const order = (p: ReturnType<typeof presentMcq>) => p.choices.map((ch) => ch.text).join('|');
test('같은 문제 · 같은 회차면 같은 구성, 다른 시드면 순서가 달라짐', () => {
  assert.equal(order(presentMcq(fixedQ, 3)), order(presentMcq(fixedQ, 3)));
  assert.equal(order(arrangeMcq(poolQ, seededRandom(1))), order(arrangeMcq(poolQ, seededRandom(1))));
  const orders = new Set(Array.from({ length: 20 }, (_, n) => order(arrangeMcq(fixedQ, seededRandom(n)))));
  assert.ok(orders.size > 5);
  // 원본 문제는 바뀌지 않는다
  assert.deepEqual(fixedQ.choices, ['정답', '오답1', '오답2', '오답3']);
});
test('섞은 뒤에도 정답 판정이 맞음 (모든 정답 위치 · 여러 시드)', () => {
  const positions = new Set<number>();
  for (let answer = 0; answer < 4; answer++) {
    const q = { ...fixedQ, answer };
    for (let seed = 0; seed < 50; seed++) {
      const p = arrangeMcq(q, seededRandom(seed));
      assert.equal(p.choices.length, 4);
      assert.equal(p.choices.filter((ch) => ch.correct).length, 1);
      assert.equal(p.choices[p.answer].text, q.choices[answer]);
      assert.equal(p.choices[p.answer].source, answer);
      assert.deepEqual([...p.choices.map((ch) => ch.text)].sort(), [...q.choices].sort());
      positions.add(p.answer);
    }
  }
  assert.equal(positions.size, 4);
  assert.equal(correctChoiceText({ ...fixedQ, answer: 2 }), '오답2');
});
test('오답 풀에서 정확히 pick 개를 중복 없이 고르고 정답은 항상 포함, 오답 이유를 함께', () => {
  for (let seed = 0; seed < 50; seed++) {
    for (const pick of [undefined, 2, 4]) {
      const p = arrangeMcq({ ...poolQ, pick }, seededRandom(seed));
      const wrong = p.choices.filter((ch) => !ch.correct);
      assert.equal(wrong.length, pick ?? 3);
      assert.equal(new Set(wrong.map((ch) => ch.text)).size, wrong.length);
      assert.ok(wrong.every((ch) => ch.why === `${ch.text} 이유` && poolQ.distractors[ch.source].text === ch.text));
      assert.equal(p.choices[p.answer].text, '정답');
      assert.equal(p.choices[p.answer].why, undefined);
    }
  }
  assert.equal(correctChoiceText(poolQ), '정답');
  // 풀이 pick 보다 적으면 있는 만큼만
  const short = arrangeMcq({ ...poolQ, distractors: poolQ.distractors.slice(0, 2) }, seededRandom(3));
  assert.equal(short.choices.length, 3);
});
test('다시 풀면 직전 회차와 정답 위치 · 오답 조합이 다름', () => {
  const wrongSet = (p: ReturnType<typeof presentMcq>) => p.choices.filter((ch) => !ch.correct).map((ch) => ch.source).sort().join(',');
  for (const q of [fixedQ, poolQ]) {
    for (let n = 1; n < 30; n++) {
      const prev = presentMcq(q, n - 1);
      const cur = presentMcq(q, n);
      assert.notEqual(cur.answer, prev.answer, `${q.id} ${n}회차 정답 위치`);
      if (q === poolQ) assert.notEqual(wrongSet(cur), wrongSet(prev), `${n}회차 오답 조합`);
    }
  }
});
test('고정 순서 옵션: fixedOrder 는 그대로, pinLast 는 마지막 보기만 고정', () => {
  for (let seed = 0; seed < 30; seed++) {
    const fixed = arrangeMcq({ ...fixedQ, fixedOrder: true }, seededRandom(seed));
    assert.deepEqual(fixed.choices.map((ch) => ch.text), fixedQ.choices);
    assert.equal(fixed.answer, 0);
    const pinned = arrangeMcq({ ...fixedQ, choices: ['가', '나', '다', '위 보기 모두'], answer: 3, pinLast: true }, seededRandom(seed));
    assert.equal(pinned.choices[3].text, '위 보기 모두');
    assert.equal(pinned.answer, 3);
  }
  // 섞을 수 없는 문제는 다시 풀어도 같은 구성 (무한 반복 없이)
  assert.equal(presentMcq({ ...fixedQ, fixedOrder: true }, 5).answer, 0);
});
test('실제 콘텐츠의 모든 객관식: 보기 구성 후 정답 텍스트가 그대로', () => {
  for (const q of Object.values(QUESTION_MAP)) {
    if (q.type !== 'mcq') continue;
    for (const attempt of [0, 1, 2]) {
      const p = presentMcq(q, attempt);
      assert.equal(p.choices[p.answer]?.text, correctChoiceText(q), q.id);
      assert.ok(p.choices.length >= 2 && p.choices.length <= 5, q.id);
    }
  }
});
test('코드 리뷰 챌린지 보기 섞기: 순열이고, 원래 인덱스로 채점하면 정답 집합이 같음', () => {
  const options = [true, false, true, false, false, true].map((correct, i) => ({ text: `o${i}`, correct }));
  const correctSet = (idx: number[]) => idx.filter((i) => options[i].correct).sort().join(',');
  for (let attempt = 0; attempt < 10; attempt++) {
    const o = shuffledOrder(options.length, 'spring-c01', attempt);
    assert.deepEqual([...o].sort(), [0, 1, 2, 3, 4, 5]);
    assert.equal(correctSet(o), '0,2,5');
  }
  assert.deepEqual(shuffledOrder(6, 'spring-c01', 1), shuffledOrder(6, 'spring-c01', 1));
  assert.notDeepEqual(shuffledOrder(6, 'spring-c01', 0), [0, 1, 2, 3, 4, 5]);
});

console.log('case improvements (#49)');
test('사례 본문은 면접에서 말하는 법 앞뒤로 나뉘고, 소제목이 없으면 전체가 앞쪽', () => {
  const body = '### 상황\n가\n\n### 결과와 검증\n나\n\n### 면접에서 말하는 법\n다';
  const [before, after] = splitCaseBody(body);
  assert.equal(before, '### 상황\n가\n\n### 결과와 검증\n나');
  assert.equal(after, '### 면접에서 말하는 법\n다');
  assert.deepEqual(splitCaseBody('### 상황\n가'), ['### 상황\n가', '']);
});
test('고려 사항: 효과 없음은 빼고, 사례 고유 고려 사항이 우선, 같은 공통 가이드는 한 번만', () => {
  const c = (tag: string): Considerations => ({ avoidWhen: [tag], sideEffects: [tag], failureModes: [tag], monitoring: [tag] });
  const guide: CaseGuide = { id: 'g', title: '가이드', summary: 's', principle: 'p', notFor: ['n'], considerations: c('guide') };
  const fix = (direction: string, extra: Partial<CaseFix>): CaseFix => ({ bottleneck: 'b', direction, principle: 'p', fit: 'applied', ...extra });
  const targets = considerationTargets(
    [
      fix('공통 1', { guide: 'g' }),
      fix('공통 2', { guide: 'g', fit: 'partial' }),
      fix('고유', { considerations: c('own'), guide: 'g' }),
      fix('효과 없음', { fit: 'ineffective', guide: 'g' }),
    ],
    { g: guide },
  );
  assert.deepEqual(
    targets.map((t) => [t.title, t.fromGuide, t.considerations.avoidWhen[0], t.guide?.id]),
    [
      ['가이드', true, 'guide', 'g'],
      ['고유', false, 'own', 'g'],
    ],
  );
});
test('실전 사례 레슨은 모두 개선 방향이 있고, 가리키는 공통 가이드가 있으며, 가이드 사용처는 레슨별로 묶인다', () => {
  for (const l of ALL_LESSONS) {
    assert.equal(!!l.improvement, isCaseCategory(l.categoryId), l.id);
    for (const f of l.improvement?.fixes ?? []) if (f.guide) assert.ok(CASE_GUIDE_MAP[f.guide], `${l.id} → ${f.guide}`);
  }
  for (const g of CASE_GUIDES) {
    const lessons = (GUIDE_USES[g.id] ?? []).map((u) => u.lesson.id);
    assert.equal(new Set(lessons).size, lessons.length, g.id);
  }
});

console.log('diagrams (#48)');
test('다이어그램: ```diagram 블록은 diagram 블록으로 읽고, 읽지 못하면 원문 + 오류', () => {
  const ok = parseMarkdown('앞 문단\n\n```diagram\n{"type":"flow","caption":"요청이 캐시를 먼저 봅니다","steps":[{"label":"요청"},{"label":"캐시"}]}\n```');
  assert.equal(ok[1].type, 'diagram');
  assert.ok(ok[1].type === 'diagram' && ok[1].diagram?.type === 'flow');
  const bad = parseMarkdown('```diagram\n{"type":"pie"}\n```');
  assert.ok(bad[0].type === 'diagram' && !bad[0].diagram && /type/.test(bad[0].error ?? ''));
  assert.equal(parseDiagram('{ 깨진 JSON').ok, false);
});
test('다이어그램 검증: 없는 참여자 · 칸 수 불일치 · 범위 밖 막대 · 큰 트리는 오류, 긴 글은 경고', () => {
  const errs = (d: unknown) => validateDiagram(d as Diagram).filter((p) => p.level === 'error').map((p) => p.message);
  const cap = '그림이 보여 주는 핵심 설명입니다';
  assert.ok(errs({ type: 'sequence', caption: cap, actors: ['A', 'B'], messages: [{ from: 'A', to: 'C', label: '요청' }] }).some((m) => /actors/.test(m)));
  assert.ok(errs({ type: 'layers', caption: cap, columns: ['1', '2', '3'], rows: [{ items: [{ label: '힙', span: 2 }] }] }).some((m) => /columns/.test(m)));
  assert.ok(errs({ type: 'timeline', caption: cap, start: 0, end: 10, lanes: [{ label: 'CPU', bars: [{ start: 8, end: 12 }] }] }).length > 0);
  const leaves = Array.from({ length: 9 }, (_, i) => ({ label: `잎${i}` }));
  assert.ok(errs({ type: 'tree', caption: cap, root: { label: '뿌리', children: [{ label: 'a', children: leaves.slice(0, 4) }, { label: 'b', children: leaves.slice(4) }] } }).some((m) => /잎/.test(m)));
  assert.ok(errs({ type: 'flow', caption: '짧음', steps: [{ label: 'a' }, { label: 'b' }] }).some((m) => /caption/.test(m)));
  const warns = validateDiagram({ type: 'flow', caption: cap, steps: [{ label: '아주 긴 상자 이름이라서 휴대폰 화면에서는 여러 줄로 접혀 보이는 상자' }, { label: 'b' }] });
  assert.ok(warns.some((p) => p.level === 'warn') && !warns.some((p) => p.level === 'error'));
  assert.deepEqual(errs({ type: 'flow', caption: cap, steps: [{ label: '요청' }, { arrow: '미스', items: [{ label: 'DB' }, { label: '캐시 저장' }] }] }), []);
});
test('다이어그램 배치: 트리 층 칸 · 연결선, 타임라인 눈금, 순서도 구간', () => {
  const heap: TreeDiagram = {
    type: 'tree',
    caption: '최소 힙',
    root: { label: '1', children: [{ label: '3', children: [{ label: '7' }, { label: '4' }] }, { label: '2' }] },
  };
  assert.deepEqual(treeRow(heap.root, 1).map((c) => [c.node?.label ?? null, c.flex]), [['3', 2], ['2', 1]]);
  assert.deepEqual(treeRow(heap.root, 2).map((c) => [c.node?.label ?? null, c.flex]), [['7', 1], ['4', 1], [null, 1]]);
  const [link] = treeLinks(heap.root, 0);
  assert.equal(link.parent, 0.5);
  assert.deepEqual(link.children.map((x) => Number(x.toFixed(4))), [0.3333, 0.8333]);
  const t = (start: number, end: number) => timelineTicks({ type: 'timeline', caption: '', start, end, lanes: [] } as TimelineDiagram);
  assert.deepEqual(t(0, 10), [0, 2, 4, 6, 8, 10]);
  assert.deepEqual(t(0, 300), [0, 50, 100, 150, 200, 250, 300]);
  const seq: SequenceDiagram = { type: 'sequence', caption: '', actors: ['A', 'B', 'C'], messages: [] };
  assert.deepEqual(sequenceSpan(seq, { from: 'C', to: 'A' }), { left: 1 / 6, right: 5 / 6, toRight: false, self: false });
  assert.equal(sequenceSpan(seq, { from: 'B', to: 'B' }).self, true);
  // 이웃한 참여자 사이 짧은 화살표의 글은 화살표 가운데를 중심으로 넓힌다(화면 밖으로는 나가지 않음)
  const band = (l: number, r: number) => {
    const b = sequenceTextBand({ left: l, right: r });
    return { left: Number(b.left.toFixed(4)), right: Number(b.right.toFixed(4)) };
  };
  assert.deepEqual(band(0.125, 0.375), { left: 0, right: 0.5 });
  assert.deepEqual(band(0.375, 0.625), { left: 0.05, right: 0.95 });
  assert.deepEqual(band(0.125, 0.875), { left: 0.05, right: 0.95 });
  assert.deepEqual(band(0.02, 0.98), { left: 0.02, right: 0.98 });
  assert.match(describeDiagram(heap), /그림: .*1 \(3 \(7, 4\), 2\)/);
});

console.log('diagram walk');
test('따라가기: focus 번호(1부터)를 조각으로 풀고, 그림에 없는 번호 · 빈 설명은 오류', () => {
  const cap = '요청이 캐시를 먼저 보고 없으면 DB 에서 읽어 옵니다';
  const flow: FlowDiagram = {
    type: 'flow',
    caption: cap,
    steps: [{ label: '요청' }, { label: '캐시 조회' }, { label: '결과', items: [{ label: '적중' }, { label: '미스', tone: 'warning' }] }, { label: 'DB 조회' }],
    walk: [
      { focus: [1], text: '요청이 들어옵니다.' },
      { focus: ['2'], text: '먼저 캐시에서 키를 찾습니다.' },
      { focus: [3], text: '있으면 바로 돌려주고, 없으면 미스입니다.' },
      { focus: ['3.2', 4], text: '미스일 때만 DB 까지 갑니다.' },
    ],
  };
  assert.deepEqual(validateDiagram(flow).filter((p) => p.level === 'error'), []);
  // 나란한 상자가 있는 단계는 단계 번호가 그 상자 전체를 가리킨다
  assert.deepEqual(walkExpand(flow, 3), ['3.1', '3.2']);
  assert.deepEqual(walkExpand(flow, '3.2'), ['3.2']);
  assert.deepEqual(walkExpand(flow, 9), []);
  assert.ok(walkTargets(flow).includes('3') && walkTargets(flow).includes('3.1') && !walkTargets(flow).includes('1.1'));
  const errs = (d: unknown) => validateDiagram(d as Diagram).filter((p) => p.level === 'error').map((p) => p.message);
  assert.ok(errs({ ...flow, walk: [{ focus: [1], text: '요청이 들어옵니다.' }, { focus: [5], text: '없는 단계를 가리킵니다.' }] }).some((m) => /그림에 없습니다/.test(m)));
  assert.ok(errs({ ...flow, walk: [{ focus: [1], text: '' }, { focus: [2], text: '설명' }] }).some((m) => /text/.test(m)));
  assert.ok(errs({ ...flow, walk: [{ focus: [1], text: '한 단계뿐인 따라가기' }] }).some((m) => /walk/.test(m)));
  assert.ok(errs({ ...flow, walk: [{ focus: [], text: '가리키는 곳이 없음' }, { focus: [1, 1], text: '같은 번호 두 번' }] }).length >= 2);
  // 종류별 번호: 순서도는 메시지(메모 포함), 계층은 행 · 행.상자, 트리는 경로, 타임라인은 레인 · 레인.막대 · m표시선
  const seq = { type: 'sequence', caption: cap, actors: ['A', 'B'], messages: [{ from: 'A', to: 'B', label: '요청' }, { note: '처리 중' }, { from: 'B', to: 'A', label: '응답', reply: true }] } as Diagram;
  assert.deepEqual(walkTargets(seq), ['1', '2', '3']);
  const layers = { type: 'layers', caption: cap, rows: [{ items: [{ label: 'a' }] }, { items: [{ label: 'b' }, { label: 'c' }] }] } as Diagram;
  assert.deepEqual(walkExpand(layers, 2), ['2.1', '2.2']);
  const tree = { type: 'tree', caption: cap, root: { label: '뿌리', children: [{ label: 'a' }, { label: 'b', children: [{ label: 'c' }] }] } } as Diagram;
  assert.deepEqual(walkTargets(tree), ['1', '1.1', '1.2', '1.2.1']);
  assert.deepEqual(walkExpand(tree, '1'), ['1']);
  assert.deepEqual(treeRow((tree as TreeDiagram).root, 2).map((c) => c.path), [null, '1.2.1']);
  const timeline = { type: 'timeline', caption: cap, start: 0, end: 10, lanes: [{ label: 'P1', bars: [{ start: 0, end: 4 }, { start: 6, end: 8 }] }], marks: [{ at: 5, label: '선점' }] } as Diagram;
  assert.deepEqual(walkTargets(timeline), ['1.1', '1.2', 'm1', '1']);
  assert.deepEqual(walkExpand(timeline, 'm1'), ['m1']);
});
test('따라가기: 단계마다 조각의 강조 수준(지금 · 지나옴 · 아직 · 그 밖), 누른 조각의 단계, 말풍선 줄', () => {
  const flow: FlowDiagram = {
    type: 'flow',
    caption: '요청이 캐시를 먼저 보고 없으면 DB 에서 읽어 옵니다',
    steps: [{ label: '요청' }, { label: '캐시 조회' }, { items: [{ label: '적중' }, { label: '미스' }] }, { label: 'DB 조회' }, { label: '로그' }],
    walk: [
      { focus: [1], text: '요청이 들어옵니다.' },
      { focus: [2], text: '캐시에서 키를 찾습니다.' },
      { focus: ['3.2', 4], text: '미스일 때만 DB 까지 갑니다.' },
      { focus: [2], text: '읽어 온 값을 캐시에 채웁니다.' },
    ],
  };
  assert.deepEqual(walkLevels(flow, 1), { '1': 'seen', '2': 'focus', '3.1': 'rest', '3.2': 'ahead', '4': 'ahead', '5': 'rest' });
  // 뒤 단계에서 다시 가리키는 조각이라도 이미 지나왔으면 '지나옴'
  assert.equal(walkLevels(flow, 2)['2'], 'seen');
  assert.equal(walkLevels(flow, 3)['2'], 'focus');
  // 같은 조각을 여러 단계가 가리키면 지금 단계 다음 것부터 돌아가며 고른다
  assert.equal(walkStepFor(flow, '2'), 1);
  assert.equal(walkStepFor(flow, '2', 1), 3);
  assert.equal(walkStepFor(flow, '2', 3), 1);
  assert.equal(walkStepFor(flow, '5'), -1);
  // 말풍선은 그 단계가 가리키는 맨 아래 줄 밑에
  assert.equal(walkAnchorRow(flow, 2), 3);
  assert.equal(walkAnchorRow(flow, 0), 0);
  assert.match(describeDiagram(flow), /따라가기: 1\. 요청이 들어옵니다\. 2\. /);
});

console.log('algorithm trace');
const LANGS: SolveLanguage[] = ['python', 'javascript', 'java', 'kotlin', 'cpp'];
const sameLines = (lines: number[]) => Object.fromEntries(LANGS.map((l) => [l, lines])) as Record<SolveLanguage, number[]>;
const sampleCode = Object.fromEntries(LANGS.map((l) => [l, 'def solution(arr):\n    lo, hi = 0, len(arr)\n\n    while lo < hi:\n        lo += 1\n    return lo\n'])) as Record<SolveLanguage, string>;
const sampleTrace = (): AlgoTrace => ({
  input: [[1, 3, 5]],
  output: 3,
  regions: { init: sameLines([2]), loop: sameLines([4, 5]), done: sameLines([6]) },
  views: [
    { id: 'arr', type: 'array', label: 'arr', values: [1, 3, 5] },
    { id: 'vars', type: 'vars', values: { lo: 0 } },
  ],
  steps: [
    { at: 'init', text: '`lo` 는 0, `hi` 는 배열 길이 3에서 시작합니다.', state: { arr: { pointers: { lo: 0, hi: 3 } } } },
    { at: 'loop', text: '`lo` 를 한 칸 옮깁니다. 지나온 칸은 흐리게 둡니다.', state: { arr: { pointers: { lo: 1, hi: 3 }, mark: { muted: [0] } }, vars: { values: { lo: 1 } } } },
    { at: 'done', text: '`lo` 가 `hi` 와 만나면 3을 돌려줍니다.', state: { arr: { pointers: { lo: 3, hi: 3 }, mark: { success: [0, 1, 2] } }, vars: { values: { lo: 3 }, mark: { success: ['lo'] } } } },
  ],
});
test('동작 따라가기: 단계의 그림은 views 정의 위에 그 단계 상태만 덮어쓴다 (앞 단계는 이어받지 않음)', () => {
  const t = sampleTrace();
  const [arr1, vars1] = resolveTraceViews(t, 1);
  assert.ok(arr1.type === 'array' && arr1.label === 'arr');
  assert.deepEqual(arr1.type === 'array' && [arr1.values, arr1.pointers, arr1.mark], [[1, 3, 5], { lo: 1, hi: 3 }, { muted: [0] }]);
  assert.deepEqual(vars1.type === 'vars' && vars1.values, { lo: 1 });
  // 2단계의 muted 표시는 3단계로 넘어오지 않는다
  const [arr2] = resolveTraceViews(t, 2);
  assert.deepEqual(arr2.type === 'array' && arr2.mark, { success: [0, 1, 2] });
  assert.deepEqual(traceLines(t, 1, 'kotlin'), [4, 5]);
  assert.deepEqual(traceLines(t, 9, 'python'), []);
  // 포인터가 겹치는 칸 수 · '끝 다음 칸'은 전체 단계 기준 — 단계가 바뀌어도 그림 높이가 같다
  assert.ok(arr2.type === 'array');
  assert.deepEqual(arr2.type === 'array' && pointersAt(arr2), [[], [], [], ['lo', 'hi']]);
  assert.equal(maxPointerStack(t, 'arr'), 2);
  assert.equal(usesEndSlot(t, 'arr'), true);
  assert.equal(usesEndSlot(t, 'vars'), false);
  assert.deepEqual(toneOf({ success: [1, 2], muted: [0] }), { '0': 'muted', '1': 'success', '2': 'success' });
  assert.deepEqual(toneOf<[number, number]>({ primary: [[1, 2]] }, (c) => `${c[0]},${c[1]}`), { '1,2': 'primary' });
});
test('동작 따라가기: 실행 중인 줄 발췌는 공통 들여쓰기를 빼고, 건너뛴 곳을 표시한다', () => {
  const ex = codeExcerpt(sampleCode.python, [5, 4, 2, 99]);
  assert.deepEqual(ex, [
    { n: 2, text: 'lo, hi = 0, len(arr)', gap: false },
    { n: 4, text: 'while lo < hi:', gap: true },
    { n: 5, text: '    lo += 1', gap: false },
  ]);
  assert.deepEqual(codeExcerpt(sampleCode.python, []), []);
});
test('동작 따라가기 검증: 없는 구간 · 범위 밖 줄 · 포인터 · 색 대상 · 그림 id 는 오류', () => {
  const errs = (t: AlgoTrace) => validateTrace(t, sampleCode).filter((p) => p.level === 'error').map((p) => p.message);
  assert.deepEqual(validateTrace(sampleTrace(), sampleCode), []);
  const edit = (f: (t: AlgoTrace) => void) => {
    const t = sampleTrace();
    f(t);
    return errs(t);
  };
  assert.ok(edit((t) => (t.steps[1].at = 'nowhere')).some((m) => /regions 에 없습니다/.test(m)));
  assert.ok(edit((t) => (t.regions.loop.cpp = [40])).some((m) => /40번째 줄이 없습니다/.test(m)));
  assert.ok(edit((t) => (t.steps[0].state = { arr: { pointers: { lo: 4 } } })).some((m) => /pointers\.lo/.test(m)));
  assert.ok(edit((t) => (t.steps[0].state = { arr: { mark: { success: [3] } } })).some((m) => /그림에 없습니다/.test(m)));
  assert.ok(edit((t) => (t.steps[0].state = { arr: { mark: { blue: [0] } as never } })).some((m) => /색/.test(m)));
  assert.ok(edit((t) => (t.steps[0].state = { queue: { values: [] } })).some((m) => /views 에 없습니다/.test(m)));
  assert.ok(edit((t) => (t.steps = t.steps.slice(0, 2))).some((m) => /steps 는/.test(m)));
  assert.ok(edit((t) => (t.steps[0].text = '짧음')).some((m) => /text/.test(m)));
  assert.ok(edit((t) => t.views.push({ id: 'arr', type: 'array', values: [] })).some((m) => /겹칩니다/.test(m)));
  // 빈 줄 · 닫는 괄호뿐인 줄, 쓰이지 않는 구간은 경고
  const t = sampleTrace();
  t.regions.loop.python = [3, 4];
  t.regions.unused = sameLines([2]);
  const warns = validateTrace(t, sampleCode).filter((p) => p.level === 'warn').map((p) => p.message);
  assert.ok(warns.some((m) => /빈 줄/.test(m)) && warns.some((m) => /unused/.test(m)));
  // 표 · 그래프
  const grid = sampleTrace();
  grid.views = [{ id: 'dp', type: 'grid', rows: [[0, 1], [1, 2]], rowLabels: ['a', 'b'], colLabels: ['x', 'y'], mark: { primary: [[1, 1]] } }];
  grid.steps.forEach((s) => (s.state = undefined));
  assert.deepEqual(errs(grid), []);
  grid.steps[0].state = { dp: { mark: { primary: [[2, 0]] } } };
  assert.ok(errs(grid).some((m) => /그림에 없습니다/.test(m)));
  const graph = sampleTrace();
  graph.views = [{ id: 'g', type: 'graph', nodes: [{ id: 'A', x: 0, y: 0 }, { id: 'B', x: 1, y: 1 }], edges: [{ from: 'A', to: 'B', label: 3 }] }];
  graph.steps.forEach((s) => (s.state = undefined));
  graph.steps[0].state = { g: { mark: { success: ['A'] }, edgeMark: { primary: ['B-A'] }, notes: { B: 3 } } };
  assert.deepEqual(errs(graph), []);
  graph.views = [{ ...graph.views[0], directed: true } as AlgoTrace['views'][number]];
  assert.ok(errs(graph).some((m) => /edgeMark/.test(m)), '방향 그래프는 간선 방향이 맞아야 한다');
});
test('콘텐츠의 동작 따라가기는 모두 구조 검증을 통과하고, 그 구현의 코드 줄을 가리킨다', () => {
  for (const p of ALL_ALGO_PATTERNS) {
    p.implementations.forEach((im, i) => {
      if (!im.trace) return;
      const errors = validateTrace(im.trace, im.code).filter((x) => x.level === 'error');
      assert.deepEqual(errors, [], `${p.id}#${i + 1}`);
      assert.equal(im.trace.input.length, p.example.signature.params.length, `${p.id}#${i + 1} input`);
    });
  }
});

console.log('readability');
test('읽기 쉬운 글: 괄호 밖에서 문장을 끊고, 긴 문장 · 문단 · 목록 항목 · 괄호 풀이를 찾는다', () => {
  assert.deepEqual(splitSentences('p75(사용자 75%가 겪는 값. 예시)가 4.8초였습니다. 버전은 v1.2 입니다. 끝'), ['p75(사용자 75%가 겪는 값. 예시)가 4.8초였습니다.', '버전은 v1.2 입니다.', '끝']);
  assert.deepEqual(parentheticals('A(가(나)다)와 B(라)'), ['가(나)다', '라']);
  // 반열린 구간 표기는 괄호 짝이 맞지 않아도 문장을 끊는다, 인라인 코드 안의 괄호 · 점은 풀이 · 문장 끝이 아니다
  assert.deepEqual(splitSentences('구간 (j, i] 의 합입니다. 구간 [lo, hi) 를 좁힙니다. 끝'), ['구간 (j, i] 의 합입니다.', '구간 [lo, hi) 를 좁힙니다.', '끝']);
  assert.deepEqual(readabilityIssues('`repository.findById(id).orElseThrow(() -> new NotFoundException(id))` 로 바꿉니다.'), []);
  assert.deepEqual(readabilityIssues('구매 이력(`purchaseRepo.findOneBy({ userId, productId, status: PAID })`)을 먼저 확인합니다.'), []);
  const kinds = (text: string) => readabilityIssues(text).map((i) => i.kind);
  assert.deepEqual(kinds('짧은 문장입니다. 이것도 짧습니다.'), []);
  const long = `${'가'.repeat(READABILITY.sentence)}입니다.`;
  assert.deepEqual(kinds(long), ['sentence']);
  assert.deepEqual(kinds(`- ${long}`), ['sentence']);
  assert.deepEqual(kinds(`용어(${'풀'.repeat(READABILITY.paren + 1)})를 씁니다.`), ['paren']);
  assert.deepEqual(kinds('RUM(실제 사용자 측정 방식)으로 LCP(가장 큰 요소가 그려진 시점)의 p75(사용자 75%의 값)를 봤습니다.'), ['parens']);
  // 짧은 표기 괄호 — (예시), (L4) — 는 겹쳐도 세지 않는다
  assert.deepEqual(kinds('p75(예시)가 4.8초(예시)에서 2.1초(예시)로 줄었습니다.'), []);
  const sentence = `${'나'.repeat(60)}입니다. `;
  assert.deepEqual(kinds(sentence.repeat(6)), ['paragraph']);
  assert.deepEqual(kinds(`1. ${sentence.repeat(4)}`), ['item']);
  // 코드 블록 · 표 · 그림 · 소제목은 보지 않는다
  assert.deepEqual(kinds(`### ${'제'.repeat(200)}\n\n\`\`\`text\n${'코'.repeat(400)}\n\`\`\`\n\n| a | b |\n|---|---|\n| ${'표'.repeat(200)} | 1 |`), []);
});

console.log('web pages');
test('웹 정적 페이지: 콘텐츠 화면마다 제목 · 설명 · 본문 HTML, 앱 기능 화면은 noindex', () => {
  const pages = staticPages('/');
  const paths = pages.map((p) => p.path);
  assert.equal(new Set(paths).size, paths.length);
  const expected = [
    '',
    'algorithm',
    'review',
    'interview',
    'about',
    'privacy',
    ...ALL_LESSONS.map((l) => `interview/lesson/${l.id}`),
    ...CS_CATEGORIES.map((c) => `interview/${c.id}`),
    ...(CASE_GUIDES.length ? ['interview/guides', ...CASE_GUIDES.map((g) => `interview/guide/${g.id}`)] : []),
  ];
  for (const p of expected) assert.ok(paths.includes(p), p);
  for (const page of pages.filter((p) => !p.noindex)) {
    const text = page.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    assert.ok(page.title.length >= 2 && page.description.length >= 20, page.path);
    assert.ok(/<h1>/.test(page.html) && text.length >= 200, `${page.path}: 본문이 짧음 (${text.length}자)`);
    assert.ok(!/<script/i.test(page.html), `${page.path}: 본문에 script 태그`);
    assert.ok(!/href="\/[^"]*[^/"]"/.test(page.html.replace(/href="\/"/g, '')), `${page.path}: 사이트 안 링크는 / 로 끝나야 함`);
  }
  // 다이어그램은 정적 페이지에 목록 · 표와 설명으로 담긴다
  for (const l of ALL_LESSONS.filter((x) => x.body.includes('```diagram'))) {
    const html = pages.find((p) => p.path === `interview/lesson/${l.id}`)!.html;
    assert.ok(/<figure class="diagram">[\s\S]*?<p class="caption">/.test(html), `${l.id}: 다이어그램`);
    assert.ok(!html.includes('```diagram') && !/"type":/.test(html), `${l.id}: 다이어그램 원문이 보임`);
    // 단계별 따라가기의 설명은 그림 안에 목록으로 실린다
    const walks = parseMarkdown(l.body).filter((b) => b.type === 'diagram' && b.diagram?.walk?.length).length;
    assert.equal((html.match(/<ol class="walk">/g) ?? []).length, walks, `${l.id}: 따라가기`);
  }
  // 알고리즘 유형 페이지에는 동작 따라가기의 입력과 단계 설명이 실린다
  for (const p of ALL_ALGO_PATTERNS) {
    const html = pages.find((x) => x.path === `algorithm/pattern/${p.id}`)!.html;
    assert.equal((html.match(/<ol class="walk">/g) ?? []).length, p.implementations.filter((im) => im.trace).length, `${p.id}: 동작 따라가기`);
  }
  // 실전 사례 레슨은 개선 방향 정리를 '면접에서 말하는 법' 앞에 싣는다
  for (const l of ALL_LESSONS.filter((x) => x.improvement)) {
    const html = pages.find((p) => p.path === `interview/lesson/${l.id}`)!.html;
    const at = html.indexOf('<h2>개선 방향과 원리</h2>');
    assert.ok(at > 0, l.id);
    if (/^###\s+면접에서 말하는 법/m.test(l.body)) assert.ok(at < html.indexOf('<h2>면접에서 말하는 법</h2>'), l.id);
  }
  // 앱 기능 화면은 본문 없이 noindex
  for (const p of ['onboarding', 'quiz', 'cards', 'settings']) {
    const page = pages.find((x) => x.path === p)!;
    assert.ok(page.noindex && page.html === '', p);
  }
  // 리뷰 실전 퀴즈(문제를 푸는 화면)는 첫 화면용 본문을 둔 채 noindex — sitemap 에서 빠진다
  const challenges = pages.filter((p) => p.path.startsWith('review/challenge/'));
  assert.equal(challenges.length, Object.keys(CHALLENGE_MAP).length);
  for (const page of challenges) assert.ok(page.noindex && /<h1>/.test(page.html), page.path);
  // 하위 경로 배포에서도 링크가 그 경로 아래를 가리킨다
  assert.ok(staticPages('/sub/').every((p) => !/href="\/(?!sub\/)/.test(p.html)));
});

console.log('date');
test('연속 학습일', () => {
  const today = new Date(2026, 9, 9);
  const k = (d: number) => dayKey(new Date(2026, 9, d));
  assert.equal(computeStreak({ [k(9)]: 1, [k(8)]: 2, [k(7)]: 1, [k(5)]: 1 }, today), 3);
  assert.equal(computeStreak({ [k(8)]: 1, [k(7)]: 1 }, today), 2); // 오늘 아직 안 했으면 어제부터
  assert.equal(computeStreak({ [k(6)]: 1 }, today), 0);
  assert.equal(computeBestStreak({ [k(1)]: 1, [k(2)]: 1, [k(3)]: 1, [k(7)]: 1 }), 3);
});

console.log(`\n✅ ${passed}개 테스트 통과`);

/**
 * 콘텐츠 검증 스크립트
 *
 *   npx tsx scripts/validate-content.ts                 # 전체 검증 + 알고리즘 구현 예제 실행
 *   npx tsx scripts/validate-content.ts --quick         # 구조 검증만
 *   npx tsx scripts/validate-content.ts --section patterns --only two-pointer --langs python,java
 *   npx tsx scripts/validate-content.ts --section cs --only os,network
 *   npx tsx scripts/validate-content.ts --section patterns --only binary-search   # 토픽 id 또는 유형 id
 *
 * --section: cs | review | algo-quiz | patterns | output (쉼표로 여러 개 — output 은 출력 맞추기 문제의 코드를 실행해 출력을 맞춰 본다)
 * --langs: python | javascript | java | kotlin | cpp (기본: 전부)
 *
 * Kotlin 은 KOTLINC(컴파일러 경로)와 KOTLIN_JAVA_HOME(컴파일·실행 JDK)로 다른 버전 조합(예: 1.8 · JDK 8)을 지정할 수 있다.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

import { ALGO_TOPICS } from '../src/content/algorithm/topics';
import { CS_CATEGORIES } from '../src/content/cs/categories';
import { REVIEW_FRAMEWORKS } from '../src/content/review/frameworks';
import type {
  AlgoPattern,
  AlgoTopicContent,
  AlgoTrace,
  CaseFix,
  CaseGuide,
  CodeSnippet,
  Considerations,
  CompareMode,
  CsCategoryContent,
  CsLesson,
  FollowUp,
  InterviewCard,
  OutputLanguage,
  QuizQuestion,
  ReviewChallenge,
  ReviewFrameworkContent,
  ReviewVariantContent,
  Signature,
  SolveLanguage,
  TestCase,
  ValueType,
} from '../src/content/types';
import { correctChoiceText } from '../src/features/progress/choices';
import { parseDiagram, validateDiagram, type Diagram } from '../src/lib/diagram';
import { READABILITY, READABILITY_LABEL, readabilityIssues, type ReadabilityKind } from '../src/lib/readability';
import { validateTrace } from '../src/lib/trace';
import { isOutputLanguage, OUTPUT_LANGUAGES, resolveQuestionVariant } from '../src/features/progress/code-variant';
import { formatValue, resultsMatch } from './lib/harness/compare';
import { buildCppProgram, mapCppErrors } from './lib/harness/cpp-harness';
import { buildJavaProgram, mapJavaErrors } from './lib/harness/java-harness';
import { buildKotlinProgram, mapKotlinErrors } from './lib/harness/kotlin-harness';
import { parseHarnessOutput } from './lib/harness/protocol';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// 학습 데이터 (npm run content:sync 로 채워진 전체 또는 샘플 콘텐츠). TJ_CONTENT_DATA 로 비공개 콘텐츠 폴더를 직접 지정할 수 있다
const CONTENT = process.env.TJ_CONTENT_DATA ? resolve(process.env.TJ_CONTENT_DATA) : join(ROOT, 'src', 'content', 'data');

/* ------------------------------------------------------------------ */
/* CLI                                                                  */
/* ------------------------------------------------------------------ */

const argv = process.argv.slice(2);
function flag(name: string): boolean {
  return argv.includes(`--${name}`);
}
function option(name: string): string | undefined {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}
const QUICK = flag('quick');
const ONLY = option('only')?.split(',').filter(Boolean);
const SECTIONS = new Set((option('section') ?? 'cs,review,algo-quiz,patterns,output').split(','));
const ALL_LANGS: SolveLanguage[] = ['python', 'javascript', 'java', 'kotlin', 'cpp'];
const LANGS = (option('langs')?.split(',') ?? ALL_LANGS) as SolveLanguage[];

const KOTLINC = process.env.KOTLINC ?? 'kotlinc';
const KOTLIN_ENV = process.env.KOTLIN_JAVA_HOME ? { ...process.env, JAVA_HOME: process.env.KOTLIN_JAVA_HOME } : process.env;
const KOTLIN_JAVA = process.env.KOTLIN_JAVA_HOME ? join(process.env.KOTLIN_JAVA_HOME, 'bin', 'java') : 'java';

/* ------------------------------------------------------------------ */
/* 리포트                                                               */
/* ------------------------------------------------------------------ */

const errors: string[] = [];
const warnings: string[] = [];
const err = (where: string, msg: string) => errors.push(`✗ [${where}] ${msg}`);
const warn = (where: string, msg: string) => warnings.push(`△ [${where}] ${msg}`);

const seenIds = new Map<string, string>();
function checkId(id: unknown, where: string) {
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(id)) {
    err(where, `id 형식 오류: ${String(id)} (소문자/숫자/하이픈만)`);
    return;
  }
  const prev = seenIds.get(id);
  if (prev) err(where, `id 중복: ${id} (이미 ${prev}에서 사용)`);
  seenIds.set(id, where);
}

/* ------------------------------------------------------------------ */
/* RichText 검사                                                        */
/* ------------------------------------------------------------------ */

const CODE_LANGS = new Set([
  'diagram',
  'java',
  'kotlin',
  'python',
  'cpp',
  'javascript',
  'typescript',
  'sql',
  'json',
  'yaml',
  'bash',
  'tsx',
  'vue',
  'html',
  'css',
  'text',
]);

function nonEmpty(v: unknown, where: string, field: string, min = 1): v is string {
  if (typeof v !== 'string' || v.trim().length < min) {
    err(where, `${field} 가 비어있거나 너무 짧습니다 (최소 ${min}자)`);
    return false;
  }
  return true;
}

/** 인라인 코드(`...`) 안의 내용은 굵게(**) 검사에서 제외한다 */
function stripInlineCode(text: string): string {
  return text.replace(/`[^`]*`/g, '');
}

function checkInline(text: string, where: string, field: string) {
  if (text.includes('\n')) warn(where, `${field}: 한 줄 필드에 줄바꿈이 있습니다`);
  const ticks = (text.match(/`/g) ?? []).length;
  if (ticks % 2 !== 0) err(where, `${field}: 인라인 코드 백틱(\`) 짝이 맞지 않습니다: ${text.slice(0, 60)}`);
  const bold = (stripInlineCode(text).match(/\*\*/g) ?? []).length;
  if (bold % 2 !== 0) err(where, `${field}: 굵게(**) 짝이 맞지 않습니다: ${text.slice(0, 60)}`);
}

/** ```diagram 블록 — JSON · 구조 · 휴대폰에서 읽히는 한도 (src/lib/diagram.ts, docs/CONTENT_GUIDE.md 2-1) */
function checkDiagram(source: string, where: string, field: string) {
  const parsed = parseDiagram(source);
  const problems = parsed.ok ? validateDiagram(parsed.diagram) : [{ level: 'error' as const, message: parsed.error }];
  const label = parsed.ok ? ` (${(parsed.diagram as Diagram).type}${parsed.diagram.title ? ` · ${parsed.diagram.title}` : ''})` : '';
  for (const p of problems) (p.level === 'error' ? err : warn)(where, `${field}: 다이어그램${label} — ${p.message}`);
  diagramCount++;
  if (parsed.ok && parsed.diagram.walk?.length) walkCount++;
}
let diagramCount = 0;
let walkCount = 0;

/** 읽기 쉬운 글 점검(src/lib/readability.ts) 건수 — 목록은 길어서 요약만 보여 주고, 자세한 위치는 scripts/readability.ts 가 알려 준다 */
const readability: Partial<Record<ReadabilityKind, number>> = {};

function checkRich(text: unknown, where: string, field: string, min = 1) {
  if (!nonEmpty(text, where, field, min)) return;
  // 퀴즈 지문(prompt)은 한 문장으로 판단하는 진술이 많아 글 점검에서 뺀다 (scripts/readability.ts 와 같은 범위)
  if (field !== 'prompt') for (const issue of readabilityIssues(text)) readability[issue.kind] = (readability[issue.kind] ?? 0) + 1;
  const lines = text.split('\n');
  let inCode = false;
  let paragraph: string[] = [];
  const flushParagraph = () => {
    const joined = paragraph.join('\n');
    const bold = (paragraph.map(stripInlineCode).join('\n').match(/\*\*/g) ?? []).length;
    if (bold % 2 !== 0) err(where, `${field}: 굵게(**) 짝이 맞지 않습니다: "${joined.slice(0, 80)}"`);
    paragraph = [];
  };
  let diagram: string[] | null = null;
  for (const raw of lines) {
    const line = raw.trimEnd();
    const fence = line.match(/^\s*```\s*([\w+-]*)\s*$/);
    if (fence) {
      if (!inCode) {
        flushParagraph();
        const lang = fence[1];
        if (lang && !CODE_LANGS.has(lang)) err(where, `${field}: 지원하지 않는 코드 블록 언어 "${lang}"`);
        if (/^\s+```/.test(line)) warn(where, `${field}: 코드 펜스(\`\`\`)는 줄 맨 앞에서 시작하세요`);
        if (lang === 'diagram') diagram = [];
      } else if (diagram) {
        checkDiagram(diagram.join('\n'), where, field);
        diagram = null;
      }
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      diagram?.push(raw);
      continue;
    }
    if (line.trim() === '') {
      flushParagraph();
      continue;
    }
    if (/^#{1,2}\s/.test(line)) warn(where, `${field}: '#'/'##' 제목은 지원하지 않습니다 ('###'만): ${line}`);
    if (/\[[^\]]+\]\([^)]+\)/.test(line)) warn(where, `${field}: 링크 문법은 지원하지 않습니다: ${line.slice(0, 60)}`);
    if (/^\s{2,}[-*]\s/.test(raw)) warn(where, `${field}: 중첩 목록은 지원하지 않습니다: ${line.trim().slice(0, 60)}`);
    // 인라인 코드 안의 태그(`<button>` 등)는 코드로 보여주므로 괜찮다
    if (/<\/?(br|b|i|code|p|div|span)\b/i.test(stripInlineCode(line))) warn(where, `${field}: HTML 태그는 지원하지 않습니다`);
    const ticks = (line.match(/`/g) ?? []).length;
    if (ticks % 2 !== 0) err(where, `${field}: 인라인 코드 백틱 짝이 맞지 않습니다: "${line.slice(0, 80)}"`);
    paragraph.push(line);
  }
  flushParagraph();
  if (inCode) err(where, `${field}: 코드 블록(\`\`\`)이 닫히지 않았습니다`);
}

function checkSnippet(s: CodeSnippet | undefined, where: string, field: string) {
  if (!s || typeof s !== 'object') {
    err(where, `${field} 코드가 없습니다`);
    return;
  }
  if (!CODE_LANGS.has(s.language)) err(where, `${field}.language 오류: ${s.language}`);
  if (!nonEmpty(s.source, where, `${field}.source`, 10)) return;
  const firstLine = s.source.replace(/^\n+/, '').split('\n')[0];
  if (/^\s{2,}\S/.test(firstLine) && !/^\s*(@|\/\/|#|\*)/.test(firstLine)) {
    warn(where, `${field}.source 첫 줄이 들여쓰기 되어 있습니다 (첫 열부터 작성 권장)`);
  }
  if (s.source.includes('\t')) warn(where, `${field}.source 에 탭 문자가 있습니다 (공백 사용 권장)`);
}

/* ------------------------------------------------------------------ */
/* 퀴즈 · 카드                                                           */
/* ------------------------------------------------------------------ */

/** 보기를 위치로 가리키는 해설 — 화면에서 보기 순서를 섞으므로 'A번' · '**B**' 대신 보기 내용으로 가리킨다 */
const CHOICE_POSITION_REF = /\*\*[A-E][.,:]?\*\*|(?<![A-Za-z0-9_`])[A-E]번(?![가-힣])|(선택지|보기) ?[A-E①-⑤](?![A-Za-z0-9])|[①-⑤]번 ?보기|(첫|두|세|네|마지막) ?번째 (보기|선택지)/;
/** 다른 보기를 가리키는 보기 — 섞으면 뜻이 바뀌므로 fixedOrder · pinLast 가 필요하다 */
const ORDER_DEPENDENT_CHOICE = /위(의)? 보기|위 (내용|설명) (모두|전부)|(보기|위의 것) (모두|전부)|모두 (정답|맞다|옳다)$|정답 없음|보기 중 없음/;
const MCQ_POOL_RECOMMENDED = 5;

function checkMcqText(text: unknown, w: string, field: string, used: Set<string>) {
  if (!nonEmpty(text, w, field)) return;
  checkInline(text as string, w, field);
  const key = (text as string).trim();
  if (used.has(key)) err(w, `${field}: 다른 보기와 같은 내용입니다`);
  used.add(key);
}

/** 질문 · 해설에 쓰인 언어 이름 — 다른 언어 버전에서도 그대로 보이면 안 된다 */
const LANGUAGE_NAME = /Python|파이썬|JavaScript|자바스크립트|TypeScript|타입스크립트|Kotlin|코틀린|Java(?!Script)|자바(?!스크립트)/;

/**
 * 출력 맞추기 문제 — 'output' 태그는 실행해 맞춰 볼 출력(`output`)이 있어야 하고, 다른 언어 버전(`variants`)은 'output' 문제에만 둔다.
 * 언어 버전은 대표 언어 버전과 같은 규칙으로 검사하고(`resolveQuestionVariant` 로 합친 문제), 언어 이름이 든 질문 · 해설은 덮어써야 한다.
 */
function checkOutputQuestion(q: QuizQuestion, categoryId: string, where: string, w: string) {
  const tagged = q.tags?.includes('output') ?? false;
  const variants = Object.entries(q.variants ?? {}) as [string, NonNullable<QuizQuestion['variants']>[OutputLanguage]][];
  if (variants.length && !tagged) err(w, `다른 언어 버전(variants)이 있으면 tags 에 'output' 을 답니다`);
  if (!tagged) {
    if (q.output !== undefined) err(w, `output 은 'output' 태그 문제에만 씁니다`);
    return;
  }
  const base = q.code?.language;
  if (!isOutputLanguage(base)) {
    err(w, `'output' 문제의 코드는 ${OUTPUT_LANGUAGES.join(' · ')} 중 하나여야 합니다 (현재 ${base ?? '코드 없음'})`);
    return;
  }
  if (typeof q.output !== 'string' || !q.output.trim()) err(w, `'output' 문제는 대표 코드의 실제 출력(output)이 필요합니다`);
  for (const [lang, v] of variants) {
    const vw = `${w}@${lang}`;
    if (!isOutputLanguage(lang)) {
      err(vw, `언어 버전은 ${OUTPUT_LANGUAGES.join(' · ')} 만 둡니다`);
      continue;
    }
    if (lang === base) err(vw, `대표 언어(${base})와 같은 언어 버전은 두지 않습니다`);
    if (!v) continue;
    checkSnippet(v.code, vw, 'code');
    if (v.code && v.code.language !== lang) err(vw, `code.language 가 '${lang}' 이어야 합니다 (현재 '${v.code.language}')`);
    if (typeof v.output !== 'string' || !v.output.trim()) err(vw, `언어 버전에도 실제 출력(output)이 필요합니다`);
    if (q.type === 'ox' && v.answer !== undefined && typeof v.answer !== 'boolean') err(vw, 'O/X 문제의 answer 는 boolean');
    if (q.type === 'mcq' && q.correct !== undefined && (v.choices !== undefined || v.answer !== undefined)) err(vw, '오답 풀 문제는 correct · distractors 로 덮어씁니다');
    if (q.type === 'mcq' && q.correct === undefined && (v.correct !== undefined || v.distractors !== undefined)) err(vw, '고정 보기 문제는 choices · answer 로 덮어씁니다');
    if (v.prompt === undefined && LANGUAGE_NAME.test(q.prompt)) err(vw, `질문에 언어 이름("${q.prompt.match(LANGUAGE_NAME)?.[0]}")이 있어 ${lang} 버전에서도 보입니다 — prompt 를 덮어쓰거나 질문에서 언어 이름을 빼세요`);
    if (v.prompt !== undefined) checkRich(v.prompt, vw, 'prompt', 5);
    if (v.explanation === undefined && LANGUAGE_NAME.test(q.explanation)) err(vw, `해설에 언어 이름("${q.explanation.match(LANGUAGE_NAME)?.[0]}")이 있어 ${lang} 버전에서도 보입니다 — explanation 을 덮어쓰세요`);
    if (v.explanation === undefined && new RegExp('^\\s*```' + base, 'm').test(q.explanation)) err(vw, `해설에 ${base} 코드 블록이 있어 ${lang} 버전에서도 보입니다 — explanation 을 덮어쓰세요`);
    checkQuestion(resolveQuestionVariant(q, lang).question, categoryId, where, lang);
  }
}

function checkQuestion(q: QuizQuestion, categoryId: string, where: string, variantOf?: OutputLanguage) {
  const w = variantOf ? `${where}/${q?.id}@${variantOf}` : `${where}/${q?.id}`;
  if (!variantOf) {
    checkId(q.id, w);
    checkOutputQuestion(q, categoryId, where, w);
  }
  if (q.categoryId !== categoryId) err(w, `categoryId 가 '${categoryId}' 이어야 합니다 (현재 '${q.categoryId}')`);
  if (![1, 2, 3].includes(q.difficulty)) err(w, `difficulty 는 1|2|3`);
  checkRich(q.prompt, w, 'prompt', 5);
  checkRich(q.explanation, w, 'explanation', 20);
  if (q.code) checkSnippet(q.code, w, 'code');
  if (q.type === 'mcq') {
    const shuffled = q.correct !== undefined || !q.fixedOrder;
    if (shuffled && typeof q.explanation === 'string' && CHOICE_POSITION_REF.test(q.explanation)) {
      err(w, `해설이 보기를 위치로 가리킵니다("${q.explanation.match(CHOICE_POSITION_REF)?.[0]}") — 보기 순서는 섞이므로 보기 내용으로 가리키세요`);
    }
    const used = new Set<string>();
    if (q.correct !== undefined || q.distractors !== undefined) {
      // 오답 풀 형식
      if ((q as { choices?: unknown }).choices !== undefined || (q as { answer?: unknown }).answer !== undefined) {
        err(w, `오답 풀 형식(correct · distractors)과 choices · answer 를 함께 쓸 수 없습니다`);
      }
      checkMcqText(q.correct, w, 'correct', used);
      const pool = Array.isArray(q.distractors) ? q.distractors : [];
      if (!Array.isArray(q.distractors)) err(w, `distractors 는 배열이어야 합니다`);
      const pick = q.pick ?? 3;
      if (!Number.isInteger(pick) || pick < 1 || pick > 4) err(w, `pick 은 1~4 (보기는 정답 포함 2~5개)`);
      if (pool.length < Math.max(3, pick)) err(w, `오답 풀이 ${pool.length}개 — 최소 ${Math.max(3, pick)}개 필요`);
      else if (pool.length < MCQ_POOL_RECOMMENDED) warn(w, `오답 풀이 ${pool.length}개 — ${MCQ_POOL_RECOMMENDED}~7개 권장 (다시 풀 때 보기 조합이 바뀌도록)`);
      pool.forEach((d, i) => {
        checkMcqText(d?.text, w, `distractors[${i}].text`, used);
        if (nonEmpty(d?.why, w, `distractors[${i}].why`, 5)) checkInline(d.why, w, `distractors[${i}].why`);
      });
      return;
    }
    if (!Array.isArray(q.choices) || q.choices.length < 2 || q.choices.length > 5) {
      err(w, `choices 는 2~5개`);
      return;
    }
    q.choices.forEach((c, i) => checkMcqText(c, w, `choices[${i}]`, used));
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.choices.length) {
      err(w, `answer 인덱스 범위 오류: ${q.answer}`);
    }
    if (q.fixedOrder && q.pinLast) warn(w, `fixedOrder 면 pinLast 는 필요 없습니다`);
    const dependent = q.choices.filter((c, i) => ORDER_DEPENDENT_CHOICE.test(c) && !(q.pinLast && i === q.choices.length - 1));
    if (dependent.length && !q.fixedOrder) {
      warn(w, `다른 보기를 가리키는 보기가 있습니다(${dependent.map((c) => `"${c}"`).join(', ')}) — 순서를 섞지 않으려면 fixedOrder, 마지막에 두려면 pinLast`);
    }
  } else if (q.type === 'ox') {
    if (typeof q.answer !== 'boolean') err(w, `ox 문제의 answer 는 boolean`);
  } else {
    err(w, `알 수 없는 type: ${(q as { type: string }).type}`);
  }
}

function checkCard(c: InterviewCard, categoryId: string, where: string) {
  const w = `${where}/${c?.id}`;
  checkId(c.id, w);
  if (c.categoryId !== categoryId) err(w, `categoryId 가 '${categoryId}' 이어야 합니다`);
  if (![1, 2, 3].includes(c.difficulty)) err(w, `difficulty 는 1|2|3`);
  nonEmpty(c.question, w, 'question', 8);
  checkRich(c.answer, w, 'answer', 60);
  if (!Array.isArray(c.keywords) || c.keywords.length < 2 || c.keywords.length > 8) err(w, `keywords 는 2~8개`);
  else c.keywords.forEach((k, i) => nonEmpty(k, w, `keywords[${i}]`));
  checkFollowUps(c, w);
}

/** 꼬리 질문: 1~3개, 각각 질문 + 답변, 추가 꼬리 질문은 0~2개이고 그 안에는 더 두지 않는다 */
function checkFollowUps(c: InterviewCard, w: string) {
  if (c.followUps === undefined) return warn(w, 'followUps 가 없습니다 (꼬리 질문 1~3개 권장)');
  if (!Array.isArray(c.followUps) || c.followUps.length < 1 || c.followUps.length > 3) return err(w, 'followUps 는 1~3개');
  const seen = new Set([c.question.trim()]);
  const checkOne = (f: FollowUp, at: string, nested: boolean) => {
    if (!f || typeof f !== 'object' || Array.isArray(f)) return err(w, `${at}: { question, answer } 객체여야 합니다`);
    if (nonEmpty(f.question, w, `${at}.question`, 8)) {
      if (seen.has(f.question.trim())) err(w, `${at}: 같은 질문이 이미 있습니다: ${f.question}`);
      seen.add(f.question.trim());
    }
    checkRich(f.answer, w, `${at}.answer`, nested ? 30 : 50);
    if (typeof f.answer === 'string') {
      if (f.answer.length > (nested ? 500 : 700)) warn(w, `${at}.answer: ${f.answer.length}자 — 꼬리 질문 답변은 말하듯 짧게(${nested ? '1~3' : '2~4'}문장)`);
      if (/^###\s/m.test(f.answer)) err(w, `${at}.answer: 꼬리 질문 답변에는 ### 제목을 쓰지 않습니다`);
    }
    if (nested) {
      if ('followUps' in f) err(w, `${at}: 추가 꼬리 질문은 한 단계까지만 둡니다`);
      return;
    }
    const deeper = f.followUps;
    if (deeper === undefined) return;
    if (!Array.isArray(deeper) || deeper.length < 1 || deeper.length > 2) return err(w, `${at}.followUps 는 1~2개 (없으면 필드를 빼세요)`);
    deeper.forEach((d, j) => checkOne(d, `${at}.followUps[${j}]`, true));
  };
  c.followUps.forEach((f, i) => checkOne(f, `followUps[${i}]`, false));
}


async function importDefault<T>(file: string): Promise<T | null> {
  if (!existsSync(file)) return null;
  const mod = await import(pathToFileURL(file).href);
  return (mod.default ?? null) as T | null;
}

/** 레슨 구조와 퀴즈 연결 — 레슨마다 확인 퀴즈 5개 이상(기초 포함), 퀴즈의 lessonId 는 같은 카테고리의 레슨 */
function checkLessons(lessons: CsLesson[], quiz: QuizQuestion[], categoryId: string, where: string) {
  const ids = new Set<string>();
  lessons.forEach((l, i) => {
    const w = `${where}/${l?.id}`;
    checkId(l.id, w);
    ids.add(l.id);
    if (!new RegExp(`^cs-${categoryId}-l\\d{2}$`).test(l.id)) err(w, `레슨 id 는 'cs-${categoryId}-l01' 형식 (${i + 1}번째)`);
    if (l.categoryId !== categoryId) err(w, `categoryId 가 '${categoryId}' 이어야 합니다`);
    if (![1, 2, 3].includes(l.difficulty)) err(w, 'difficulty 는 1|2|3');
    nonEmpty(l.title, w, 'title', 2);
    nonEmpty(l.summary, w, 'summary', 10) && checkInline(l.summary, w, 'summary');
    if (!Number.isInteger(l.minutes) || l.minutes < 2 || l.minutes > 10) err(w, 'minutes 는 2~10 정수');
    checkRich(l.body, w, 'body', 600);
    if (typeof l.body === 'string' && !/^###\s/m.test(l.body)) warn(w, "body 에 '###' 섹션 제목이 없습니다");
    if (!Array.isArray(l.keyPoints) || l.keyPoints.length < 3 || l.keyPoints.length > 6) err(w, 'keyPoints 는 3~6개');
    l.keyPoints?.forEach((k, j) => nonEmpty(k, w, `keyPoints[${j}]`, 5) && checkInline(k, w, `keyPoints[${j}]`));
    // 확인 퀴즈는 5문제를 기초 → 중급 → 심화 순으로 낸다 (progress/lessons.ts 의 arrangeLessonCheck)
    const linked = quiz.filter((q) => q.lessonId === l.id);
    if (linked.length < 5) err(w, `확인 퀴즈(lessonId 로 연결된 문제)가 ${linked.length}개입니다 — 5개 이상 필요`);
    else if (!linked.some((q) => q.difficulty === 1)) err(w, '확인 퀴즈에 기초(난이도 1) 문제가 없어 중급부터 출제됩니다 — 기초 문제 1개 이상 필요');
    else if (new Set(linked.map((q) => q.difficulty)).size === 1) warn(w, '확인 퀴즈가 한 난이도로만 되어 있습니다');
  });
  for (const q of quiz) {
    if (q.lessonId && !ids.has(q.lessonId)) err(`${where}/${q.id}`, `lessonId '${q.lessonId}' 레슨이 이 카테고리에 없습니다`);
  }
  if (lessons.length) {
    const unlinked = quiz.filter((q) => !q.lessonId).length;
    if (unlinked) warn(where, `레슨에 연결되지 않은 퀴즈가 ${unlinked}개 있습니다 (해설에서 이론으로 이동할 수 없음)`);
  }
}

/** 실전 사례 레슨의 본문 섹션 — 이 순서대로 있어야 한다 (docs/CONTENT_GUIDE.md 3-2) */
const CASE_SECTIONS = ['상황', '원인 분석', '선택지와 트레이드오프', '적용한 해결 방안', '결과와 검증', '면접에서 말하는 법'];

/** 실전 사례 카테고리(group 'case') — 레슨 섹션 템플릿, 판단형 퀴즈는 오답 풀 형식, 질문 카드는 경험이 없을 때의 답변 포함 */
function checkCaseContent(content: CsCategoryContent, where: string, guides: Map<string, CaseGuide>, usedGuides: Set<string>) {
  for (const l of content.lessons ?? []) {
    checkCaseImprovement(l, guides, usedGuides, `${where}/${l.id}`);
    const headings = typeof l.body === 'string' ? [...l.body.matchAll(/^###\s+(.+?)\s*$/gm)].map((m) => m[1]) : [];
    let at = -1;
    for (const name of CASE_SECTIONS) {
      const i = headings.findIndex((h, k) => k > at && h.startsWith(name));
      if (i < 0) {
        err(`${where}/${l.id}`, `사례 레슨 본문에 '### ${name}' 섹션이 없거나 순서가 다릅니다 (순서: ${CASE_SECTIONS.join(' → ')})`);
        break;
      }
      at = i;
    }
  }
  for (const q of content.quiz) {
    if (q.type === 'mcq' && q.correct === undefined) err(`${where}/${q.id}`, '사례 퀴즈의 객관식은 오답 풀 형식(correct · distractors)으로 씁니다');
  }
  for (const c of content.cards) {
    if (typeof c.answer === 'string' && !c.answer.includes('경험이 없다면')) {
      err(`${where}/${c.id}`, "사례 질문 카드 답변에 '경험이 없다면' 으로 시작하는 대안 답변이 없습니다");
    }
  }
}

/* ------------------------------------------------------------------ */
/* 실전 사례 — 개선 방향 · 원리 · 고려 사항 (docs/CONTENT_GUIDE.md 3-2)     */
/* ------------------------------------------------------------------ */

const CASE_FITS = new Set(['applied', 'partial', 'ineffective']);
const CONSIDERATION_KEYS: (keyof Considerations)[] = ['avoidWhen', 'sideEffects', 'failureModes', 'monitoring'];

/** 인라인 문장 배열 — 개수 범위와 문장마다 인라인 문법 */
function checkInlineList(list: unknown, w: string, field: string, min: number, max: number) {
  if (!Array.isArray(list) || list.length < min || list.length > max) return err(w, `${field} 는 ${min}~${max}개`);
  list.forEach((x, i) => nonEmpty(x, w, `${field}[${i}]`, 5) && checkInline(x, w, `${field}[${i}]`));
}

/** 고려 사항 — 쓰지 말아야 할 때 · 새로 생기는 문제 · 실패 모드와 대응 · 이상을 알아차리는 지표, 항목마다 1~5개 */
function checkConsiderations(c: Considerations | undefined, w: string, field: string) {
  if (!c || typeof c !== 'object') return err(w, `${field} 가 없습니다`);
  for (const k of CONSIDERATION_KEYS) checkInlineList(c[k], w, `${field}.${k}`, 1, 5);
}

/** 공통 개선 방향 (cs/case-guides.ts) — id → 가이드. 파일이 없으면 빈 Map */
async function loadCaseGuides(): Promise<Map<string, CaseGuide>> {
  const where = 'cs/case-guides';
  const guides = await importDefault<CaseGuide[]>(join(CONTENT, 'cs', 'case-guides.ts'));
  const map = new Map<string, CaseGuide>();
  if (!guides) {
    warn(where, '파일 없음 — 실전 사례의 공통 개선 방향이 없습니다');
    return map;
  }
  if (!Array.isArray(guides)) {
    err(where, 'default export 는 CaseGuide[] 여야 합니다');
    return map;
  }
  for (const g of guides) {
    const w = `${where}/${g?.id}`;
    if (typeof g.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(g.id)) err(w, "id 는 소문자 · 숫자 · '-' (예: 'cache', 'read-replica')");
    else if (map.has(g.id)) err(w, 'id 가 중복됩니다');
    else map.set(g.id, g);
    nonEmpty(g.title, w, 'title', 2);
    nonEmpty(g.summary, w, 'summary', 20) && checkInline(g.summary, w, 'summary');
    checkRich(g.principle, w, 'principle', 60);
    if (typeof g.principle === 'string' && /^###\s/m.test(g.principle)) err(w, "principle 에는 '###' 소제목을 쓰지 않습니다 (화면이 소제목을 붙임)");
    checkInlineList(g.notFor, w, 'notFor', 1, 5);
    checkConsiderations(g.considerations, w, 'considerations');
  }
  console.log(`  cs/case-guides: 공통 개선 방향 ${map.size}`);
  return map;
}

/**
 * 실전 사례 레슨의 개선 방향 — 문제 상황 + 병목 → 방향 → 원리 2~6개(적용 1개 이상, 일부 효과 · 효과 없음 후보 1개 이상).
 * 적용 · 일부 효과인 방향은 공통 가이드(guide)나 이 사례만의 고려 사항(considerations)이 있어야 한다.
 */
function checkCaseImprovement(l: CsLesson, guides: Map<string, CaseGuide>, usedGuides: Set<string>, w: string) {
  const imp = l.improvement;
  if (!imp) return err(w, '사례 레슨에 improvement(문제 상황 · 병목 → 개선 방향 → 원리)가 없습니다');
  nonEmpty(imp.problem, w, 'improvement.problem', 10) && checkInline(imp.problem, w, 'improvement.problem');
  if (!Array.isArray(imp.fixes) || imp.fixes.length < 2 || imp.fixes.length > 6) return err(w, 'improvement.fixes 는 2~6개');
  imp.fixes.forEach((f: CaseFix, i) => {
    const fw = `improvement.fixes[${i}]`;
    nonEmpty(f.bottleneck, w, `${fw}.bottleneck`, 5) && checkInline(f.bottleneck, w, `${fw}.bottleneck`);
    nonEmpty(f.direction, w, `${fw}.direction`, 3) && checkInline(f.direction, w, `${fw}.direction`);
    nonEmpty(f.principle, w, `${fw}.principle`, 15) && checkInline(f.principle, w, `${fw}.principle`);
    if (!CASE_FITS.has(f.fit)) err(w, `${fw}.fit 은 applied | partial | ineffective`);
    if (f.guide !== undefined) {
      if (!guides.has(f.guide)) err(w, `${fw}.guide '${f.guide}' 가 cs/case-guides.ts 에 없습니다`);
      else usedGuides.add(f.guide);
    }
    if (f.considerations !== undefined) {
      if (f.fit === 'ineffective') warn(w, `${fw}: 효과 없음인 방향에는 고려 사항을 두지 않습니다 (화면에 보이지 않음)`);
      checkConsiderations(f.considerations, w, `${fw}.considerations`);
    } else if (f.fit !== 'ineffective' && !f.guide) {
      err(w, `${fw}: 적용 · 일부 효과인 방향은 공통 가이드(guide) 또는 이 사례의 고려 사항(considerations)이 있어야 합니다`);
    }
  });
  if (!imp.fixes.some((f) => f.fit === 'applied')) err(w, "improvement.fixes 에 적용한 방향(fit: 'applied')이 없습니다");
  if (!imp.fixes.some((f) => f.fit !== 'applied')) {
    err(w, "improvement.fixes 가 모두 적용한 방향입니다 — 효과가 없거나 일부만 듣는 후보(fit: 'ineffective' | 'partial')를 1개 이상 짚어 주세요");
  }
}

async function validateCs() {
  const guides = await loadCaseGuides();
  const usedGuides = new Set<string>();
  for (const cat of CS_CATEGORIES.filter((c) => !ONLY || ONLY.includes(c.id))) {
    const file = join(CONTENT, 'cs', `${cat.id}.ts`);
    const where = `cs/${cat.id}`;
    const content = await importDefault<CsCategoryContent>(file);
    if (!content) {
      warn(where, '파일 없음');
      continue;
    }
    if (!Array.isArray(content.quiz) || !Array.isArray(content.cards)) {
      err(where, 'default export 는 { quiz: [], cards: [] } 형태여야 합니다');
      continue;
    }
    content.quiz.forEach((q) => checkQuestion(q, cat.id, where));
    collectOutputRuns(content.quiz, where);
    content.cards.forEach((c) => checkCard(c, cat.id, where));
    const lessons = content.lessons ?? [];
    if (!Array.isArray(lessons)) err(where, 'lessons 는 배열이어야 합니다');
    else checkLessons(lessons, content.quiz, cat.id, where);
    if (cat.group === 'case') checkCaseContent(content, where, guides, usedGuides);
    else if (Array.isArray(lessons)) {
      for (const l of lessons) if (l.improvement) err(`${where}/${l.id}`, 'improvement 는 실전 사례(case-*) 레슨에만 둡니다');
    }
    console.log(`  cs/${cat.id}: 이론 ${lessons.length} · 퀴즈 ${content.quiz.length} · 카드 ${content.cards.length}`);
  }
  // 어느 사례도 가리키지 않는 공통 가이드 (--only 로 일부만 볼 때는 판단할 수 없음)
  if (!ONLY) {
    for (const id of guides.keys()) if (!usedGuides.has(id)) warn(`cs/case-guides/${id}`, '이 개선 방향을 가리키는 사례 레슨이 없습니다');
  }
}

async function validateAlgoQuiz() {
  for (const topic of ALGO_TOPICS.filter((t) => !ONLY || ONLY.includes(t.id))) {
    const file = join(CONTENT, 'algorithm', 'quiz', `${topic.id}.ts`);
    const where = `algo-quiz/${topic.id}`;
    const content = await importDefault<AlgoTopicContent>(file);
    if (!content) {
      warn(where, '파일 없음');
      continue;
    }
    checkRich(content.primer, where, 'primer', content.questions.length ? 100 : 0);
    content.questions.forEach((q) => checkQuestion(q, topic.id, where));
    collectOutputRuns(content.questions, where);
    console.log(`  algo-quiz/${topic.id}: 퀴즈 ${content.questions.length}`);
  }
}

/* ------------------------------------------------------------------ */
/* 출력 맞추기 문제 실행                                                 */
/* ------------------------------------------------------------------ */

interface OutputRun {
  where: string;
  language: OutputLanguage;
  source: string;
  expected: string;
  /** 정답 보기 (객관식) — 실제 출력의 줄이 모두 들어 있어야 한다 */
  correct?: string;
  /** 오답 보기 — 실제 출력과 같으면 안 된다 */
  wrong?: string[];
}

const outputRuns: OutputRun[] = [];

/** 'output' 태그 문제의 대표 코드와 언어 버전을 실행 목록에 넣는다 (실행은 output 섹션에서) */
function collectOutputRuns(questions: QuizQuestion[], where: string) {
  for (const q of questions) {
    if (!q.tags?.includes('output')) continue;
    const resolved = resolveQuestionVariant(q, undefined);
    for (const lang of resolved.languages) {
      const r = resolveQuestionVariant(q, lang).question;
      if (!r.code || typeof r.output !== 'string') continue;
      outputRuns.push({
        where: `${where}/${q.id}${lang === resolved.language ? '' : `@${lang}`}`,
        language: lang,
        source: r.code.source,
        expected: r.output,
        correct: r.type === 'mcq' ? correctChoiceText(r) : undefined,
        wrong: r.type !== 'mcq' ? undefined : r.correct !== undefined ? r.distractors.map((d) => d.text) : r.choices.filter((_, i) => i !== r.answer),
      });
    }
  }
}

/** 줄 끝 공백과 끝의 빈 줄을 무시하고 비교한다 */
const normalizeOutput = (s: string) =>
  s
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .replace(/\n+$/, '')
    .replace(/^\n+/, '');

/** import 줄은 밖으로 빼고, main 이 없으면 문장들을 main 으로 감싼다 (Java · Kotlin 문제 코드는 보통 main 없이 쓴다) */
function splitImports(source: string): { imports: string[]; body: string } {
  const lines = source.replace(/^\n+/, '').split('\n');
  const imports = lines.filter((l) => /^import\s/.test(l));
  return { imports, body: lines.filter((l) => !/^import\s/.test(l)).join('\n') };
}

function javaProgram(source: string): { file: string; mainClass: string; text: string } {
  if (/\bstatic\s+void\s+main\s*\(/.test(source)) {
    const before = source.slice(0, source.search(/\bstatic\s+void\s+main\s*\(/));
    const mainClass = [...before.matchAll(/\bclass\s+(\w+)/g)].pop()?.[1] ?? 'Main';
    const publicClass = source.match(/public\s+(?:final\s+)?class\s+(\w+)/)?.[1];
    return { file: `${publicClass ?? mainClass}.java`, mainClass, text: source };
  }
  const { imports, body } = splitImports(source);
  const text = [
    'import java.util.*;',
    'import java.util.function.*;',
    'import java.util.stream.*;',
    ...imports,
    'public class Main {',
    '    public static void main(String[] args) throws Exception {',
    body,
    '    }',
    '}',
  ].join('\n');
  return { file: 'Main.java', mainClass: 'Main', text };
}

function kotlinProgram(source: string, pkg: string): string {
  if (/\bfun\s+main\s*\(/.test(source)) return `package ${pkg}\n${source}`;
  const { imports, body } = splitImports(source);
  return [`package ${pkg}`, ...imports, 'fun main() {', body, '}'].join('\n');
}

async function hasTool(cmd: string, args: string[], env?: NodeJS.ProcessEnv): Promise<boolean> {
  const r = await exec(cmd, args, { timeoutMs: 60_000, env });
  return r.code === 0;
}

/** 실행 결과를 기대 출력 · 정답 보기와 맞춰 본다 */
function compareOutput(run: OutputRun, r: ExecOutput): void {
  if (r.timedOut) {
    err(run.where, `실행 시간이 초과되었습니다 (${run.language})`);
    return;
  }
  if (r.code !== 0) {
    const lines = (r.stderr || r.stdout).trim().split('\n');
    // 예외 이름이 든 줄(Python 은 마지막 줄, Node 는 스택 앞, JVM 은 첫 줄)을 보여 준다
    const reason = lines.find((l) => /^\s*(Exception in thread|[\w.$]*(Error|Exception)\b)/.test(l)) ?? lines.slice(-3).join(' / ');
    err(run.where, `실행 실패 (${run.language}, 종료 코드 ${r.code}): ${reason.trim().slice(0, 300)}`);
    return;
  }
  const actual = normalizeOutput(r.stdout);
  if (actual !== normalizeOutput(run.expected)) {
    err(run.where, `실제 출력이 output 과 다릅니다 (${run.language})\n      output: ${JSON.stringify(normalizeOutput(run.expected))}\n      실제:   ${JSON.stringify(actual)}`);
    return;
  }
  const flat = (t: string) => t.replace(/`/g, '').replace(/\s+/g, ' ').trim();
  const same = run.wrong?.find((w) => flat(w) === flat(actual));
  if (same) err(run.where, `오답 보기 "${same}" 가 실제 출력과 같습니다`);
  if (run.correct !== undefined) {
    const correct = run.correct.replace(/`/g, '');
    const missing = actual.split('\n').map((l) => l.trim()).filter((l) => l && !correct.includes(l));
    if (missing.length) err(run.where, `정답 보기에 실제 출력 ${missing.map((l) => `"${l}"`).join(', ')} 이(가) 보이지 않습니다 — 정답 보기 또는 output 을 확인하세요`);
  }
}

async function runOutputs() {
  if (QUICK) {
    console.log(`  output: 출력 맞추기 코드 ${outputRuns.length}개 (--quick 이라 실행하지 않음)`);
    return;
  }
  if (!outputRuns.length) return;
  const dir = mkdtempSync(join(tmpdir(), 'tj-output-'));
  try {
    const tools = {
      python: await hasTool('python3', ['--version']),
      javascript: await hasTool('node', ['--version']),
      java: await hasTool('javac', ['-version']),
      kotlin: await hasTool(KOTLINC, ['-version'], KOTLIN_ENV),
    };
    for (const lang of OUTPUT_LANGUAGES) {
      if (!tools[lang] && outputRuns.some((r) => r.language === lang)) warn('output', `${lang} 실행 도구가 없어 ${lang} 출력 맞추기 코드를 실행하지 않았습니다`);
    }
    const byLang = (lang: OutputLanguage) => (tools[lang] ? outputRuns.filter((r) => r.language === lang) : []);
    const parallel = async <T,>(items: T[], n: number, fn: (item: T, i: number) => Promise<void>) => {
      let next = 0;
      await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
        while (next < items.length) {
          const i = next++;
          await fn(items[i], i);
        }
      }));
    };

    await parallel(byLang('python'), 6, async (run, i) => {
      const file = join(dir, `p${i}.py`);
      writeFileSync(file, run.source);
      compareOutput(run, await exec('python3', ['-I', file], { cwd: dir, timeoutMs: 10_000 }));
    });
    await parallel(byLang('javascript'), 6, async (run, i) => {
      const file = join(dir, /^\s*(import|export)\s/m.test(run.source) ? `j${i}.mjs` : `j${i}.js`);
      writeFileSync(file, run.source);
      compareOutput(run, await exec('node', [file], { cwd: dir, timeoutMs: 10_000 }));
    });
    await parallel(byLang('java'), 4, async (run, i) => {
      const prog = javaProgram(run.source);
      const sub = join(dir, `java${i}`);
      mkdirSync(join(sub, 'out'), { recursive: true });
      writeFileSync(join(sub, prog.file), prog.text);
      const c = await exec('javac', ['-encoding', 'UTF-8', '-nowarn', '-d', 'out', prog.file], { cwd: sub, timeoutMs: 60_000 });
      if (c.code !== 0) {
        err(run.where, `컴파일 실패 (java): ${(c.stderr || c.stdout).trim().split('\n').slice(0, 4).join(' / ').slice(0, 400)}`);
        return;
      }
      compareOutput(run, await exec('java', ['-cp', 'out', prog.mainClass], { cwd: sub, timeoutMs: 10_000 }));
    });

    // Kotlin 은 컴파일이 느려 한 번에 컴파일한다 (문제마다 패키지를 나눠 main 이 겹치지 않게). 실패한 파일은 빼고 한 번 더
    let kotlin = byLang('kotlin').map((run, i) => ({ run, pkg: `q${i}` }));
    for (let round = 0; round < 2 && kotlin.length; round++) {
      const kdir = join(dir, `kotlin${round}`);
      mkdirSync(kdir, { recursive: true });
      kotlin.forEach(({ run, pkg }) => writeFileSync(join(kdir, `${pkg}.kt`), kotlinProgram(run.source, pkg)));
      const c = await exec(KOTLINC, ['-nowarn', kdir, '-include-runtime', '-d', join(kdir, 'out.jar')], { timeoutMs: 600_000, env: KOTLIN_ENV });
      if (c.code !== 0) {
        const failed = new Set([...(c.stderr + c.stdout).matchAll(/(q\d+)\.kt:\d+:\d+: error: (.*)/g)].map((m) => m[1]));
        for (const k of kotlin.filter((k) => failed.has(k.pkg))) {
          const first = (c.stderr + c.stdout).match(new RegExp(`${k.pkg}\\.kt:(\\d+):\\d+: error: (.*)`));
          err(k.run.where, `컴파일 실패 (kotlin): ${first ? `${first[1]}번째 줄 근처: ${first[2]}` : '알 수 없는 오류'}`);
        }
        if (!failed.size) {
          err('output', `Kotlin 컴파일 실패: ${(c.stderr || c.stdout).trim().slice(0, 400)}`);
          break;
        }
        kotlin = kotlin.filter((k) => !failed.has(k.pkg));
        continue;
      }
      await parallel(kotlin, 4, async ({ run, pkg }) => {
        compareOutput(run, await exec(KOTLIN_JAVA, ['-cp', join(kdir, 'out.jar'), `${pkg}.${pkg.charAt(0).toUpperCase()}${pkg.slice(1)}Kt`], { timeoutMs: 10_000 }));
      });
      break;
    }
    const counts = OUTPUT_LANGUAGES.map((l) => `${l} ${byLang(l).length}`).join(' · ');
    console.log(`  output: 출력 맞추기 코드 ${outputRuns.length}개 실행 (${counts})`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/* ------------------------------------------------------------------ */
/* 코드 리뷰                                                            */
/* ------------------------------------------------------------------ */

const REVIEW_CATEGORIES = new Set([
  'performance',
  'security',
  'design',
  'transaction',
  'error-handling',
  'concurrency',
  'readability',
  'testing',
  'api-design',
  'state',
  'accessibility',
]);
const SEVERITIES = new Set(['critical', 'major', 'minor']);

function lineCount(source: string): number {
  return source.replace(/^\n+/, '').replace(/\s+$/, '').split('\n').length;
}

/** 리뷰 퀴즈 이슈의 줄 번호가 코드 범위 안에 있고 의미 있는 줄인지 */
function checkIssueLines(lines: unknown, source: string | undefined, iw: string) {
  const total = source ? lineCount(source) : 0;
  const srcLines = source ? source.replace(/^\n+/, '').split('\n') : [];
  if (!Array.isArray(lines) || lines.length === 0) {
    err(iw, 'lines 가 비어있습니다');
    return;
  }
  lines.forEach((n) => {
    if (!Number.isInteger(n) || n < 1 || n > total) err(iw, `라인 번호 범위 오류: ${n} (코드 ${total}줄)`);
    else if (srcLines[n - 1]?.trim() === '') warn(iw, `${n}번째 줄은 빈 줄입니다`);
    else if (/^\s*[}\])]+;?\s*$/.test(srcLines[n - 1] ?? '')) warn(iw, `${n}번째 줄은 닫는 괄호뿐입니다`);
  });
}

/** 보기는 5~6개, 정답은 숨긴 이슈와 같은 수(2~4개) */
function checkChallengeQuestion(question: ReviewChallenge['question'] | undefined, issueCount: number, w: string) {
  const opts = question?.options;
  nonEmpty(question?.prompt, w, 'question.prompt', 5);
  if (!Array.isArray(opts) || opts.length < 5 || opts.length > 6) err(w, 'question.options 는 5~6개');
  else {
    const correct = opts.filter((o) => o.correct).length;
    if (correct !== issueCount) err(w, `정답 보기 수(${correct})는 이슈 수(${issueCount})와 같아야 합니다`);
    if (new Set(opts.map((o) => o.text)).size !== opts.length) err(w, '같은 보기가 있습니다');
    opts.forEach((o, i) => nonEmpty(o.text, w, `options[${i}]`) && checkInline(o.text, w, `options[${i}]`));
  }
}

/** 리뷰 퀴즈 코드의 주석이 숨긴 이슈를 알려 주면 퀴즈가 되지 않는다 */
const SPOILER_COMMENT = /(?:\/\/|#|\/\*|\*|<!--|--)\s*.*(TODO|FIXME|문제|취약|위험|버그|안티패턴|개선 필요)/;

function checkChallengeCode(source: string | undefined, w: string) {
  if (!source) return;
  const total = lineCount(source);
  if (total < 30 || total > 80) warn(w, `리뷰 대상 코드는 30~80줄을 권장합니다 (현재 ${total}줄)`);
  source
    .replace(/^\n+/, '')
    .split('\n')
    .forEach((line, i) => {
      if (SPOILER_COMMENT.test(line)) warn(w, `${i + 1}번째 줄 주석이 정답을 알려 줄 수 있습니다: ${line.trim().slice(0, 60)}`);
    });
}

function checkPatternCode(source: string | undefined, w: string, field: string) {
  if (source && lineCount(source) > 70) warn(w, `${field} 코드는 70줄 이하를 권장합니다 (현재 ${lineCount(source)}줄)`);
}

function checklistRule(list: unknown, w: string) {
  if (!Array.isArray(list) || list.length < 3 || list.length > 6) err(w, 'checklist 는 3~6개');
  else list.forEach((c, i) => nonEmpty(c, w, `checklist[${i}]`) && checkInline(c, w, `checklist[${i}]`));
}

/** 설명에 기본 언어 코드 블록(예: ```java)이 있는데 다른 언어 버전이 덮어쓰지 않았으면 그 언어 화면에 Java 코드가 보인다 */
function checkFenceOverride(base: unknown, override: unknown, baseLang: string, lang: string, w: string, field: string) {
  const fence = (t: unknown, l: string) => typeof t === 'string' && new RegExp('^\\s*```' + l + '\\s*$', 'm').test(t);
  if (override === undefined && fence(base, baseLang)) {
    err(w, `${field} 에 ${baseLang} 코드 블록이 있어 ${lang} 버전에서 그대로 보입니다 — ${field} 를 ${lang} 로 덮어쓰세요`);
  }
  if (fence(override, baseLang)) warn(w, `${lang} 버전 ${field} 에 ${baseLang} 코드 블록이 있습니다`);
}

async function validateReviewVariants(fwId: string, baseLang: string, lang: string, content: ReviewFrameworkContent) {
  const where = `review/${fwId}-${lang}`;
  const v = await importDefault<ReviewVariantContent>(join(CONTENT, 'review', `${fwId}-${lang}.ts`));
  if (!v) {
    err(where, '파일 없음');
    return;
  }
  if (v.language !== lang) err(where, `language 가 '${lang}' 이어야 합니다`);
  const snippet = (s: { language?: string } | undefined, w: string, field: string) => {
    checkSnippet(s as never, w, field);
    if (s && s.language !== lang) err(w, `${field}.language 가 '${lang}' 이어야 합니다 (현재 '${s.language}')`);
  };
  for (const id of Object.keys(v.patterns ?? {})) if (!content.patterns.some((p) => p.id === id)) err(where, `없는 패턴 id: ${id}`);
  for (const id of Object.keys(v.challenges ?? {})) if (!content.challenges.some((c) => c.id === id)) err(where, `없는 리뷰 퀴즈 id: ${id}`);

  for (const p of content.patterns) {
    const w = `${where}/${p.id}`;
    const pv = v.patterns?.[p.id];
    if (!pv) {
      err(w, `${lang} 버전이 없습니다`);
      continue;
    }
    snippet(pv.before, w, 'before');
    snippet(pv.after, w, 'after');
    if (pv.before?.source?.trim() === pv.after?.source?.trim()) err(w, 'before 와 after 코드가 같습니다');
    if (pv.title !== undefined) nonEmpty(pv.title, w, 'title', 3);
    if (pv.summary !== undefined) nonEmpty(pv.summary, w, 'summary', 8);
    if (pv.problem !== undefined) checkRich(pv.problem, w, 'problem', 30);
    if (pv.explanation !== undefined) checkRich(pv.explanation, w, 'explanation', 50);
    if (pv.checklist !== undefined) checklistRule(pv.checklist, w);
    checkPatternCode(pv.before?.source, w, 'before');
    checkPatternCode(pv.after?.source, w, 'after');
    checkFenceOverride(p.problem, pv.problem, baseLang, lang, w, 'problem');
    checkFenceOverride(p.explanation, pv.explanation, baseLang, lang, w, 'explanation');
  }

  for (const c of content.challenges) {
    const w = `${where}/${c.id}`;
    const cv = v.challenges?.[c.id];
    if (!cv) {
      err(w, `${lang} 버전이 없습니다`);
      continue;
    }
    snippet(cv.code, w, 'code');
    snippet(cv.improved, w, 'improved');
    if (cv.code?.source?.trim() === cv.improved?.source?.trim()) err(w, 'code 와 improved 가 같습니다');
    if (cv.title !== undefined) nonEmpty(cv.title, w, 'title', 3);
    if (cv.context !== undefined) checkRich(cv.context, w, 'context', 20);
    if (cv.summary !== undefined) checkRich(cv.summary, w, 'summary', 30);
    if (cv.question !== undefined) checkChallengeQuestion(cv.question, c.issues.length, w);
    checkChallengeCode(cv.code?.source, w);
    checkFenceOverride(c.context, cv.context, baseLang, lang, w, 'context');
    checkFenceOverride(c.summary, cv.summary, baseLang, lang, w, 'summary');
    if (!Array.isArray(cv.issues) || cv.issues.length !== c.issues.length) {
      err(w, `issues 는 기본 버전과 같은 ${c.issues.length}개여야 합니다 (현재 ${cv.issues?.length ?? 0}개)`);
      continue;
    }
    cv.issues.forEach((is, i) => {
      const iw = `${w}/issues[${i}]`;
      checkIssueLines(is.lines, cv.code?.source, iw);
      if (is.title !== undefined) nonEmpty(is.title, iw, 'title', 4);
      if (is.description !== undefined) checkRich(is.description, iw, 'description', 20);
      if (is.suggestion !== undefined) checkRich(is.suggestion, iw, 'suggestion', 10);
      checkFenceOverride(c.issues[i].description, is.description, baseLang, lang, iw, 'description');
      checkFenceOverride(c.issues[i].suggestion, is.suggestion, baseLang, lang, iw, 'suggestion');
    });
  }
  const done = (o: object | undefined) => Object.keys(o ?? {}).length;
  console.log(`  review/${fwId}-${lang}: 패턴 ${done(v.patterns)}/${content.patterns.length} · 챌린지 ${done(v.challenges)}/${content.challenges.length}`);
}

async function validateReview() {
  for (const fw of REVIEW_FRAMEWORKS.filter((f) => !ONLY || ONLY.includes(f.id))) {
    const file = join(CONTENT, 'review', `${fw.id}.ts`);
    const where = `review/${fw.id}`;
    const content = await importDefault<ReviewFrameworkContent>(file);
    if (!content) {
      warn(where, '파일 없음');
      continue;
    }
    for (const p of content.patterns) {
      const w = `${where}/${p.id}`;
      checkId(p.id, w);
      if (!p.id.startsWith(`${fw.id}-p-`)) err(w, `패턴 id 는 '${fw.id}-p-…' 형식이어야 합니다`);
      if (p.framework !== fw.id) err(w, `framework 가 '${fw.id}' 이어야 합니다`);
      if (!REVIEW_CATEGORIES.has(p.category)) err(w, `category 오류: ${p.category}`);
      if (![1, 2, 3].includes(p.difficulty)) err(w, `difficulty 는 1|2|3`);
      nonEmpty(p.title, w, 'title', 3);
      nonEmpty(p.summary, w, 'summary', 8);
      checkRich(p.problem, w, 'problem', 30);
      checkSnippet(p.before, w, 'before');
      checkSnippet(p.after, w, 'after');
      if (p.before?.source?.trim() === p.after?.source?.trim()) err(w, 'before 와 after 코드가 같습니다');
      checkPatternCode(p.before?.source, w, 'before');
      checkPatternCode(p.after?.source, w, 'after');
      checkRich(p.explanation, w, 'explanation', 50);
      checklistRule(p.checklist, w);
    }
    for (const c of content.challenges) {
      const w = `${where}/${c.id}`;
      checkId(c.id, w);
      if (!new RegExp(`^${fw.id}-c\\d{2}$`).test(c.id)) err(w, `리뷰 퀴즈 id 는 '${fw.id}-c01' 형식이어야 합니다`);
      if (c.framework !== fw.id) err(w, `framework 가 '${fw.id}' 이어야 합니다`);
      if (![1, 2, 3].includes(c.difficulty)) err(w, `difficulty 는 1|2|3`);
      nonEmpty(c.title, w, 'title', 3);
      checkRich(c.context, w, 'context', 20);
      checkSnippet(c.code, w, 'code');
      checkChallengeCode(c.code?.source, w);
      checkSnippet(c.improved, w, 'improved');
      if (c.code?.source?.trim() === c.improved?.source?.trim()) err(w, 'code 와 improved 가 같습니다');
      if (!Array.isArray(c.issues) || c.issues.length < 2 || c.issues.length > 4) err(w, 'issues 는 2~4개');
      c.issues?.forEach((is, i) => {
        const iw = `${w}/issues[${i}]`;
        if (!REVIEW_CATEGORIES.has(is.category)) err(iw, `category 오류: ${is.category}`);
        if (!SEVERITIES.has(is.severity)) err(iw, `severity 오류: ${is.severity}`);
        nonEmpty(is.title, iw, 'title', 4);
        checkRich(is.description, iw, 'description', 20);
        checkRich(is.suggestion, iw, 'suggestion', 10);
        checkIssueLines(is.lines, c.code?.source, iw);
      });
      checkChallengeQuestion(c.question, c.issues?.length ?? 0, w);
      checkRich(c.summary, w, 'summary', 30);
    }
    console.log(`  review/${fw.id}: 패턴 ${content.patterns.length} · 챌린지 ${content.challenges.length}`);
    for (const lang of fw.variants ?? []) await validateReviewVariants(fw.id, fw.language, lang, content);
  }
}

/* ------------------------------------------------------------------ */
/* 알고리즘 문제                                                        */
/* ------------------------------------------------------------------ */

const VALUE_TYPES = new Set<ValueType>([
  'int',
  'long',
  'double',
  'bool',
  'string',
  'int[]',
  'long[]',
  'double[]',
  'bool[]',
  'string[]',
  'int[][]',
  'string[][]',
]);

const RESERVED = new Set(
  (
    // Java
    'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while var record yield true false null ' +
    // C++ (+ std 이름: using namespace std 때문에 매개변수명으로 쓰면 타입을 가림)
    'and auto bool delete explicit export friend inline mutable namespace operator register signed sizeof template typedef typeid typename union unsigned using virtual string vector map set queue stack pair array list deque greater less sort min max swap count find size begin end tuple hash ' +
    // JavaScript
    'function let in of typeof await arguments eval with ' +
    // Python
    'def lambda is not or pass from global nonlocal elif except raise None True False print len input str dict sum type id'
  ).split(' '),
);

function isInt(v: unknown, bits: 32 | 53): boolean {
  if (typeof v !== 'number' || !Number.isInteger(v)) return false;
  return bits === 32 ? v >= -2147483648 && v <= 2147483647 : Number.isSafeInteger(v);
}

function matchesType(v: unknown, t: ValueType): boolean {
  switch (t) {
    case 'int':
      return isInt(v, 32);
    case 'long':
      return isInt(v, 53);
    case 'double':
      return typeof v === 'number' && Number.isFinite(v);
    case 'bool':
      return typeof v === 'boolean';
    case 'string':
      return typeof v === 'string';
    case 'int[]':
    case 'long[]':
    case 'double[]':
    case 'bool[]':
    case 'string[]':
      return Array.isArray(v) && v.every((x) => matchesType(x, t.slice(0, -2) as ValueType));
    case 'int[][]':
    case 'string[][]':
      return Array.isArray(v) && v.every((x) => matchesType(x, t.slice(0, -2) as ValueType));
  }
}

/** 예제 문제의 시그니처와 테스트 입출력 형식 검사 */
function checkSignatureAndCases(
  w: string,
  sig: Signature | undefined,
  examples: TestCase[],
  tests: TestCase[],
  compare: CompareMode | undefined,
  min: { examples: number; tests: number },
): boolean {
  let ok = true;
  if (compare && !['exact', 'unordered', 'float'].includes(compare)) err(w, `compare 오류: ${compare}`);
  if (!sig || !Array.isArray(sig.params) || !VALUE_TYPES.has(sig.returns)) {
    err(w, 'signature 형식 오류');
    return false;
  }
  if (compare === 'unordered' && !['int[]', 'long[]', 'double[]', 'bool[]', 'string[]'].includes(sig.returns)) {
    err(w, "compare: 'unordered' 는 1차원 배열 반환에만 사용");
  }
  if (sig.returns === 'double' && compare !== 'float') warn(w, "double 반환은 compare: 'float' 권장");
  sig.params.forEach((prm) => {
    if (!/^[a-z][A-Za-z0-9_]*$/.test(prm.name)) err(w, `매개변수 이름 오류: ${prm.name} (camelCase)`);
    if (RESERVED.has(prm.name)) err(w, `매개변수 이름 '${prm.name}' 는 일부 언어의 예약어/표준 이름과 충돌합니다`);
    if (!VALUE_TYPES.has(prm.type)) err(w, `매개변수 타입 오류: ${prm.type}`);
  });
  const checkCases = (cases: TestCase[], label: string, minCount: number) => {
    if (!Array.isArray(cases) || cases.length < minCount) {
      err(w, `${label} 는 최소 ${minCount}개`);
      ok = false;
      return;
    }
    cases.forEach((tc, i) => {
      if (!Array.isArray(tc.input) || tc.input.length !== sig.params.length) {
        err(w, `${label}[${i}] 입력 개수가 매개변수 개수(${sig.params.length})와 다릅니다`);
        ok = false;
        return;
      }
      tc.input.forEach((v, j) => {
        if (!matchesType(v, sig.params[j].type)) {
          err(w, `${label}[${i}] 입력 ${sig.params[j].name} 이 타입 ${sig.params[j].type} 와 맞지 않습니다: ${formatValue(v, 80)}`);
          ok = false;
        }
      });
      if (!matchesType(tc.output, sig.returns)) {
        err(w, `${label}[${i}] 기대값이 반환 타입 ${sig.returns} 와 맞지 않습니다: ${formatValue(tc.output, 80)}`);
        ok = false;
      }
    });
  };
  checkCases(examples, 'examples', min.examples);
  checkCases(tests, 'tests', min.tests);
  const size = JSON.stringify([examples, tests]).length;
  if (size > 15000) warn(w, `테스트 데이터가 큽니다 (${(size / 1024).toFixed(1)}KB > 15KB)`);
  return ok;
}

/** 언어별 코드가 하니스가 부르는 solution 함수 형태인지, 오래된 컴파일러에서도 되는 문법인지 */
function checkSolutionCode(w: string, code: Record<SolveLanguage, string> | undefined, field: string): boolean {
  let ok = true;
  for (const lang of ALL_LANGS) {
    if (!nonEmpty(code?.[lang], w, `${field}.${lang}`, 20)) ok = false;
  }
  if (!code) return false;
  // 코딩 테스트 사이트의 Kotlin 은 1.8 이하인 곳이 많아 1.9 이후 문법은 쓰지 않는다
  if (code.kotlin && /\.\.<|\b[A-Z]\w*\.entries\b|\bdata\s+object\b|\benumEntries\b/.test(code.kotlin)) {
    warn(w, `${field}.kotlin 은 Kotlin 1.8 호환이어야 합니다 (..<, enum 의 entries, data object 금지)`);
  }
  if (code.kotlin && !/\bclass\s+Solution\b[\s\S]*\bfun\s+solution\s*\(/.test(code.kotlin)) {
    err(w, `${field}.kotlin 은 class Solution { fun solution(...) } 형태여야 합니다`);
    ok = false;
  }
  if (code.java && !/\bclass\s+Solution\b[\s\S]*\bsolution\s*\(/.test(code.java)) {
    err(w, `${field}.java 는 class Solution { public ... solution(...) } 형태여야 합니다`);
    ok = false;
  }
  if (code.java && /\brecord\s+\w+\s*\(|\.toList\(\)|instanceof\s+\w+\s+\w+\s*[)&|]/.test(code.java)) {
    warn(w, `${field}.java 는 Java 15 호환이어야 합니다 (record, Stream.toList(), instanceof 패턴 금지)`);
  }
  if (code.python && !/^def\s+solution\s*\(/m.test(code.python)) {
    err(w, `${field}.python 은 def solution(...) 함수가 있어야 합니다`);
    ok = false;
  }
  if (code.javascript && !/\bfunction\s+solution\s*\(/.test(code.javascript)) {
    err(w, `${field}.javascript 는 function solution(...) 함수가 있어야 합니다`);
    ok = false;
  }
  if (code.cpp && !/\bsolution\s*\(/.test(code.cpp)) {
    err(w, `${field}.cpp 는 solution(...) 함수가 있어야 합니다`);
    ok = false;
  }
  return ok;
}

/* ---- 실행기 ---- */

interface ExecOutput {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

function exec(
  cmd: string,
  args: string[],
  opts: { cwd?: string; input?: string; timeoutMs: number; env?: NodeJS.ProcessEnv },
): Promise<ExecOutput> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: opts.cwd, env: opts.env ?? process.env });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, opts.timeoutMs);
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: String(e), timedOut });
    });
    if (opts.input !== undefined) child.stdin.end(opts.input);
    else child.stdin.end();
  });
}

interface LangRun {
  fatal?: string;
  outputs: { ok: boolean; value: unknown }[];
}

async function runPython(code: string, cases: TestCase[]): Promise<LangRun> {
  const res = await exec('python3', ['-I', join(ROOT, 'scripts', 'lib', 'run_python.py')], {
    input: JSON.stringify({ code, tests: cases.map((c) => c.input), timeLimitSec: 10 }),
    timeoutMs: 120_000,
  });
  if (res.timedOut) return { fatal: '전체 시간 초과', outputs: [] };
  try {
    const parsed = JSON.parse(res.stdout);
    if (parsed.compileError) return { fatal: parsed.compileError, outputs: [] };
    return { outputs: parsed.results };
  } catch {
    return { fatal: `출력 파싱 실패: ${res.stderr || res.stdout}`.slice(0, 2000), outputs: [] };
  }
}

async function runJavascript(code: string, cases: TestCase[]): Promise<LangRun> {
  const ctx = vm.createContext({ console: { log() {}, error() {}, warn() {}, info() {} } });
  try {
    vm.runInContext(code, ctx, { timeout: 5000 });
  } catch (e) {
    return { fatal: String(e), outputs: [] };
  }
  const outputs = cases.map((c) => {
    try {
      ctx.__args = JSON.stringify(c.input);
      const out = vm.runInContext('JSON.stringify(solution(...JSON.parse(__args)))', ctx, { timeout: 10_000 });
      return { ok: true, value: out === undefined ? undefined : JSON.parse(out) };
    } catch (e) {
      return { ok: false, value: String(e) };
    }
  });
  return { outputs };
}

async function runCompiled(lang: 'java' | 'kotlin' | 'cpp', userCode: string, sig: Signature, cases: TestCase[]): Promise<LangRun> {
  const dir = mkdtempSync(join(tmpdir(), `tj-${lang}-`));
  try {
    if (lang === 'kotlin') {
      const prog = buildKotlinProgram(userCode, sig, cases);
      writeFileSync(join(dir, 'Main.kt'), prog.source);
      const c = await exec(KOTLINC, ['-nowarn', 'Main.kt', '-include-runtime', '-d', 'code.jar'], { cwd: dir, timeoutMs: 180_000, env: KOTLIN_ENV });
      if (c.code !== 0) return { fatal: mapKotlinErrors(c.stderr || c.stdout, prog.offset).slice(0, 3000), outputs: [] };
      const r = await exec(KOTLIN_JAVA, ['-jar', 'code.jar'], { cwd: dir, timeoutMs: 60_000 });
      return collectHarness(r, cases.length);
    }
    if (lang === 'java') {
      const prog = buildJavaProgram(userCode, sig, cases);
      writeFileSync(join(dir, 'Main.java'), prog.source);
      const c = await exec('javac', ['--release', '15', '-encoding', 'UTF-8', '-nowarn', '-d', 'out', 'Main.java'], {
        cwd: dir,
        timeoutMs: 60_000,
      });
      if (c.code !== 0) return { fatal: mapJavaErrors(c.stderr || c.stdout, prog.offset).slice(0, 3000), outputs: [] };
      const r = await exec('java', ['-cp', 'out', 'Main'], { cwd: dir, timeoutMs: 60_000 });
      return collectHarness(r, cases.length);
    }
    const prog = buildCppProgram(userCode, sig, cases);
    writeFileSync(join(dir, 'solution.cpp'), prog.source);
    const c = await exec('clang++', ['-std=c++17', '-O2', '-o', 'sol', 'solution.cpp'], { cwd: dir, timeoutMs: 120_000 });
    if (c.code !== 0) {
      return {
        fatal: mapCppErrors(c.stderr || c.stdout, prog.offset, userCode.split('\n').length).slice(0, 3000),
        outputs: [],
      };
    }
    const r = await exec(join(dir, 'sol'), [], { cwd: dir, timeoutMs: 60_000 });
    return collectHarness(r, cases.length);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function collectHarness(r: ExecOutput, n: number): LangRun {
  const parsed = parseHarnessOutput(r.stdout);
  const outputs: { ok: boolean; value: unknown }[] = [];
  for (let i = 0; i < n; i++) {
    const o = parsed.outputs.find((x) => x.index === i);
    outputs.push(o ? { ok: o.ok, value: o.value } : { ok: false, value: `실행되지 않음 (exit ${r.code}${r.timedOut ? ', 시간 초과' : ''}) ${r.stderr.slice(0, 300)}` });
  }
  return { outputs };
}

interface RunTarget {
  /** 리포트 위치 (예: pattern/binary-search-lower-bound#1) */
  where: string;
  code: Record<SolveLanguage, string>;
  signature: Signature;
  examples: TestCase[];
  tests: TestCase[];
  compare?: CompareMode;
}

/** 언어별 코드를 예제 + 테스트로 실행해 기대값과 비교한다 */
async function runTarget(t: RunTarget) {
  const cases = [...t.examples, ...t.tests];
  const w = t.where;
  for (const lang of LANGS) {
    const started = Date.now();
    let run: LangRun;
    if (lang === 'python') run = await runPython(t.code.python, cases);
    else if (lang === 'javascript') run = await runJavascript(t.code.javascript, cases);
    else run = await runCompiled(lang, t.code[lang], t.signature, cases);
    if (run.fatal) {
      err(w, `[${lang}] 실행 실패:\n${run.fatal}`);
      continue;
    }
    let failed = 0;
    run.outputs.forEach((o, i) => {
      const c = cases[i];
      const label = i < t.examples.length ? `examples[${i}]` : `tests[${i - t.examples.length}]`;
      if (!o.ok) {
        failed++;
        err(w, `[${lang}] ${label} 에러: ${String(o.value).slice(0, 300)}`);
      } else if (!resultsMatch(c.output, o.value, t.compare ?? 'exact')) {
        failed++;
        err(w, `[${lang}] ${label} 불일치\n      입력: ${formatValue(c.input, 200)}\n      기대: ${formatValue(c.output, 200)}\n      실제: ${formatValue(o.value, 200)}`);
      }
    });
    const ms = Date.now() - started;
    console.log(`    ${failed === 0 ? '✓' : '✗'} ${w} [${lang}] ${cases.length - failed}/${cases.length} (${ms}ms)`);
  }
}

/** Kotlin 컴파일러가 있는지 확인한다 (없으면 오류를 남기고 false) */
function checkKotlinc(section: string): boolean {
  if (!LANGS.includes('kotlin')) return true;
  const v = spawnSync(KOTLINC, ['-version'], { env: KOTLIN_ENV });
  if (v.status !== 0) {
    err(section, `${KOTLINC} 를 찾을 수 없어 Kotlin 코드를 실행하지 못했습니다. (brew install kotlin 또는 --langs 로 제외)`);
    return false;
  }
  console.log(`  ${`${v.stdout}${v.stderr}`.trim()}`);
  return true;
}

/** 실행 대상을 4개씩 병렬로 실행한다 */
async function runAll(targets: RunTarget[]) {
  const queue = [...targets];
  const workers = Array.from({ length: 4 }, async () => {
    while (queue.length) await runTarget(queue.shift()!);
  });
  await Promise.all(workers);
}

/* ------------------------------------------------------------------ */
/* 알고리즘 유형별 구현 예제                                              */
/* ------------------------------------------------------------------ */

const LANG_LABEL: Record<SolveLanguage, string> = { python: 'Python', javascript: 'JavaScript', java: 'Java', kotlin: 'Kotlin', cpp: 'C++' };

/** 핵심 해설의 언어별 줄 번호가 그 언어 코드 범위 안의 의미 있는 줄인지 */
function checkKeyPointLines(lines: Record<SolveLanguage, number[]> | undefined, code: Record<SolveLanguage, string>, w: string) {
  for (const lang of ALL_LANGS) {
    const list = lines?.[lang];
    if (!Array.isArray(list) || list.length === 0) {
      err(w, `lines.${lang} 가 비어있습니다`);
      continue;
    }
    if (list.length > 12) warn(w, `lines.${lang} 가 ${list.length}줄입니다 — 핵심 줄만 고르세요`);
    checkIssueLines(list, code?.[lang], `${w} [${LANG_LABEL[lang]}]`);
  }
}

/** 동작 따라가기 — 구조 · 한도(src/lib/trace.ts)와 입력 · 출력이 예제 문제의 타입에 맞는지. 실제 실행은 runAll 이 이 입력을 테스트에 더해서 한다 */
function checkTrace(trace: AlgoTrace, code: Record<SolveLanguage, string> | undefined, sig: Signature | undefined, iw: string): boolean {
  const w = `${iw} trace`;
  let ok = true;
  for (const p of validateTrace(trace, code)) {
    if (p.level === 'error') {
      err(w, p.message);
      ok = false;
    } else warn(w, p.message);
  }
  if (sig && Array.isArray(trace?.input)) {
    if (trace.input.length !== sig.params.length) {
      err(w, `input 개수가 매개변수 개수(${sig.params.length})와 다릅니다`);
      ok = false;
    } else {
      trace.input.forEach((v, j) => {
        if (!matchesType(v, sig.params[j].type)) {
          err(w, `input 의 ${sig.params[j].name} 이 타입 ${sig.params[j].type} 와 맞지 않습니다: ${formatValue(v, 80)}`);
          ok = false;
        }
      });
    }
    if (!matchesType(trace.output, sig.returns)) {
      err(w, `output 이 반환 타입 ${sig.returns} 와 맞지 않습니다: ${formatValue(trace.output, 80)}`);
      ok = false;
    }
  }
  if (ok) traceCount++;
  return ok;
}
let traceCount = 0;

function checkPatternStructure(p: AlgoPattern, file: string, quizIds: Set<string>, orders: Map<string, Set<number>>): boolean {
  const w = `pattern/${p?.id}`;
  checkId(p.id, w);
  if (`${p.id}.ts` !== file) err(w, `파일명(${file})과 id 가 다릅니다`);
  if (!ALGO_TOPICS.some((t) => t.id === p.topicId)) err(w, `알 수 없는 topicId: ${p.topicId}`);
  else if (!p.id.startsWith(`${p.topicId}-`)) err(w, `id 는 토픽 id(${p.topicId}-)로 시작해야 합니다`);
  if (!Number.isInteger(p.order) || p.order < 1) err(w, 'order 는 1 이상의 정수');
  else {
    const used = orders.get(p.topicId) ?? new Set<number>();
    if (used.has(p.order)) err(w, `같은 토픽에 order ${p.order} 가 이미 있습니다`);
    used.add(p.order);
    orders.set(p.topicId, used);
  }
  nonEmpty(p.title, w, 'title', 2);
  nonEmpty(p.summary, w, 'summary', 10) && checkInline(p.summary, w, 'summary');
  if (![1, 2, 3].includes(p.difficulty)) err(w, 'difficulty 는 1|2|3');
  if (!Array.isArray(p.whenToUse) || p.whenToUse.length < 2 || p.whenToUse.length > 5) err(w, 'whenToUse 는 2~5개');
  p.whenToUse?.forEach((t, i) => nonEmpty(t, w, `whenToUse[${i}]`, 5) && checkInline(t, w, `whenToUse[${i}]`));
  checkRich(p.approach, w, 'approach', 60);
  p.pitfalls?.forEach((t, i) => nonEmpty(t, w, `pitfalls[${i}]`, 5) && checkInline(t, w, `pitfalls[${i}]`));
  p.quizIds?.forEach((id) => !quizIds.has(id) && err(w, `quizIds 의 퀴즈가 없습니다: ${id}`));

  const ex = p.example;
  checkRich(ex?.description, w, 'example.description', 20);
  let ok = checkSignatureAndCases(w, ex?.signature, ex?.examples, ex?.tests, ex?.compare, { examples: 1, tests: 5 });
  if (Array.isArray(ex?.examples) && ex.examples.length > 3) warn(w, 'example.examples 는 3개 이하 권장 (화면에 모두 보입니다)');

  const impls = p.implementations;
  if (!Array.isArray(impls) || impls.length < 1 || impls.length > 3) {
    err(w, 'implementations 는 1~3개');
    return false;
  }
  impls.forEach((im, i) => {
    const iw = `${w}#${i + 1}`;
    nonEmpty(im.title, iw, 'title', 2);
    nonEmpty(im.summary, iw, 'summary', 10) && checkInline(im.summary, iw, 'summary');
    nonEmpty(im.complexity?.time, iw, 'complexity.time');
    nonEmpty(im.complexity?.space, iw, 'complexity.space');
    if (!checkSolutionCode(iw, im.code, 'code')) ok = false;
    if (!Array.isArray(im.keyPoints) || im.keyPoints.length < 2 || im.keyPoints.length > 6) err(iw, 'keyPoints 는 2~6개');
    im.keyPoints?.forEach((k, j) => {
      const kw = `${iw} keyPoints[${j}]`;
      nonEmpty(k.title, kw, 'title', 2);
      checkRich(k.explanation, kw, 'explanation', 20);
      if (im.code) checkKeyPointLines(k.lines, im.code, kw);
    });
    if (im.trace !== undefined && !checkTrace(im.trace, im.code, ex?.signature, iw)) ok = false;
  });
  const titles = impls.map((im) => im.title);
  if (new Set(titles).size !== titles.length) err(w, '구현 예제 title 이 겹칩니다');
  return ok;
}

async function validateAlgoPatterns() {
  const dir = join(CONTENT, 'algorithm', 'patterns');
  if (!existsSync(dir)) {
    err('patterns', `${dir} 폴더가 없습니다`);
    return;
  }
  const quizIds = new Set<string>();
  for (const topic of ALGO_TOPICS) {
    const c = await importDefault<AlgoTopicContent>(join(CONTENT, 'algorithm', 'quiz', `${topic.id}.ts`));
    c?.questions.forEach((q) => quizIds.add(q.id));
  }
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.ts') && f !== 'index.ts')
    .filter((f) => !ONLY || ONLY.some((o) => f.replace(/\.ts$/, '') === o || f.startsWith(`${o}-`) || f.includes(o)))
    .sort();
  const orders = new Map<string, Set<number>>();
  const patterns: AlgoPattern[] = [];
  for (const f of files) {
    const p = await importDefault<AlgoPattern>(join(dir, f));
    if (!p) {
      err(`pattern/${f}`, 'default export 가 없습니다');
      continue;
    }
    if (checkPatternStructure(p, f, quizIds, orders)) patterns.push(p);
  }
  const perTopic = ALGO_TOPICS.map((t) => `${t.id} ${patterns.filter((p) => p.topicId === t.id).length}`).join(' · ');
  const impls = patterns.reduce((n, p) => n + p.implementations.length, 0);
  console.log(`  patterns: ${files.length}개 (구조 검증 통과 ${patterns.length}개, 구현 예제 ${impls}개 · 동작 따라가기 ${traceCount}개)\n    ${perTopic}`);
  if (QUICK || !checkKotlinc('patterns')) return;
  await runAll(
    patterns.flatMap((p) =>
      p.implementations.map((im, i) => ({
        where: `pattern/${p.id}#${i + 1}`,
        code: im.code,
        signature: p.example.signature,
        examples: p.example.examples,
        // 동작 따라가기의 입력도 실제로 실행해, 그림이 보여 주는 결과가 코드의 결과와 같은지 확인한다
        tests: im.trace ? [...p.example.tests, { input: im.trace.input, output: im.trace.output }] : p.example.tests,
        compare: p.example.compare,
      })),
    ),
  );
}

/* ------------------------------------------------------------------ */

/** --section output 만 실행할 때 — 문제 검사 없이 출력 맞추기 문제만 모은다 */
async function collectOutputSources() {
  for (const cat of CS_CATEGORIES.filter((c) => !ONLY || ONLY.includes(c.id))) {
    const content = await importDefault<CsCategoryContent>(join(CONTENT, 'cs', `${cat.id}.ts`));
    if (content) collectOutputRuns(content.quiz, `cs/${cat.id}`);
  }
  for (const topic of ALGO_TOPICS.filter((t) => !ONLY || ONLY.includes(t.id))) {
    const content = await importDefault<AlgoTopicContent>(join(CONTENT, 'algorithm', 'quiz', `${topic.id}.ts`));
    if (content) collectOutputRuns(content.questions, `algo-quiz/${topic.id}`);
  }
}

async function main() {
  console.log('콘텐츠 검증 시작\n');
  if (SECTIONS.has('cs')) {
    await validateCs();
    console.log(`  다이어그램: ${diagramCount}개 (단계별 따라가기 ${walkCount}개)`);
  }
  if (SECTIONS.has('algo-quiz')) await validateAlgoQuiz();
  if (SECTIONS.has('review')) await validateReview();
  if (SECTIONS.has('patterns')) await validateAlgoPatterns();
  if (SECTIONS.has('output')) {
    // 출력 맞추기 문제는 cs · algo-quiz 를 읽을 때 모은다 — output 만 고르면 두 섹션의 문제를 따로 모은다
    if (!SECTIONS.has('cs') && !SECTIONS.has('algo-quiz')) await collectOutputSources();
    await runOutputs();
  }

  const hard = (Object.keys(READABILITY_LABEL) as ReadabilityKind[]).filter((k) => readability[k]);
  if (hard.length) {
    console.log(
      `  읽기 쉬운 글: ${hard.map((k) => `${READABILITY_LABEL[k]} ${readability[k]}`).join(' · ')} (문장 ${READABILITY.sentence}자 · 문단 ${READABILITY.paragraph}자 기준) — 위치는 npx tsx scripts/readability.ts --only <id>`,
    );
  }
  console.log('');
  if (warnings.length) {
    console.log(`경고 ${warnings.length}건`);
    warnings.forEach((m) => console.log(`  ${m}`));
  }
  if (errors.length) {
    console.log(`\n오류 ${errors.length}건`);
    errors.forEach((m) => console.log(`  ${m}`));
    process.exit(1);
  }
  console.log('\n✅ 검증 통과');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

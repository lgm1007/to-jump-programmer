/**
 * 학습 콘텐츠 스키마.
 *
 * 모든 콘텐츠는 앱 번들에 정적으로 포함된다(서버 비용 0원).
 * 문자열 필드 중 "RichText" 로 표시된 필드는 docs/CONTENT_GUIDE.md 의
 * markdown-lite 문법을 따른다.
 */

/** markdown-lite 문자열 (docs/CONTENT_GUIDE.md 참고) */
export type RichText = string;

/** 1: 기초, 2: 중급, 3: 심화 */
export type Difficulty = 1 | 2 | 3;

/** 코드 블록/하이라이팅을 지원하는 언어 */
export type CodeLanguage =
  | 'java'
  | 'kotlin'
  | 'python'
  | 'cpp'
  | 'javascript'
  | 'typescript'
  | 'sql'
  | 'json'
  | 'yaml'
  | 'bash'
  | 'tsx'
  | 'vue'
  | 'html'
  | 'css'
  | 'text';

export interface CodeSnippet {
  language: CodeLanguage;
  /** 들여쓰기 없이 첫 열부터 작성한 소스 코드 */
  source: string;
  /** 화면에 표시할 파일명 (예: OrderService.java) */
  filename?: string;
}

/* ------------------------------------------------------------------ */
/* 퀴즈 (알고리즘 개념 퀴즈 · CS 퀴즈 공용)                              */
/* ------------------------------------------------------------------ */

interface QuestionBase {
  /** 전역 유일 ID. 예: 'cs-os-q01', 'algo-sorting-q03' */
  id: string;
  /** CS 카테고리 ID 또는 알고리즘 토픽 ID */
  categoryId: string;
  difficulty: Difficulty;
  /** 질문 본문 (RichText) */
  prompt: RichText;
  /** 질문과 함께 보여줄 코드 (선택) */
  code?: CodeSnippet;
  /** `code` 의 실제 출력(표준 출력 전체). 'output' 태그 문제는 검증 스크립트가 실행해 맞춰 본다 */
  output?: string;
  /**
   * 출력 맞추기 문제의 다른 언어 버전 — 같은 개념을 그 언어답게 새로 쓴 코드와, 언어마다 달라지는 것만 덮어쓴다.
   * 대표 언어(`code.language`)는 넣지 않는다. 화면은 `progress/code-variant.ts` 의 `resolveQuestionVariant` 로 고른다
   */
  variants?: Partial<Record<OutputLanguage, QuestionVariant>>;
  /** 해설 (RichText) — 정답 이유 + 오답 선택지가 틀린 이유 */
  explanation: RichText;
  tags?: string[];
  /** 이 문제가 다루는 CS 이론 레슨 id (같은 카테고리). 레슨의 확인 퀴즈가 되고, 해설에서 레슨으로 이동할 수 있다 */
  lessonId?: string;
}

/**
 * 객관식. 보기는 볼 때마다 순서를 섞어 보여주므로(`progress/choices.ts`) 해설에서 보기를 위치(A번 · 첫 번째)로 가리키지 않는다.
 * 형식은 두 가지 — 고정 보기(`choices` + `answer`) 또는 오답 풀(`correct` + `distractors`).
 */
export type McqQuestion = McqChoicesQuestion | McqPoolQuestion;

/** 고정 보기 객관식 (2~5지) — 보기 순서만 섞는다 */
export interface McqChoicesQuestion extends QuestionBase {
  type: 'mcq';
  /** 선택지 (짧은 RichText 인라인 문법만 사용: **굵게**, `코드`) */
  choices: string[];
  /** 정답 선택지 인덱스 (0부터, 원래 순서 기준) */
  answer: number;
  /** 보기끼리 서로를 가리키는 문제("위 보기 모두" 등)라 순서를 섞지 않는다 */
  fixedOrder?: boolean;
  /** 마지막 보기("모두 맞다" 등)를 맨 뒤에 고정하고 나머지만 섞는다 */
  pinLast?: boolean;
  correct?: never;
  distractors?: never;
}

/** 오답 풀 객관식 — 볼 때마다 오답 풀에서 `pick` 개를 골라 정답과 함께 섞는다 */
export interface McqPoolQuestion extends QuestionBase {
  type: 'mcq';
  /** 정답 보기 (인라인 RichText). `explanation` 은 정답 이유만 적는다 */
  correct: string;
  /** 오답 풀 (5~7개 권장, 최소 3개) — 서로 겹치지 않는 그럴듯한 오해 */
  distractors: Distractor[];
  /** 한 번에 보여줄 오답 수 (기본 3) */
  pick?: number;
  choices?: never;
  answer?: never;
}

/** 오답 보기와 그 보기가 틀린 이유 — 이번에 보인 오답의 이유만 해설에 함께 보여준다 */
export interface Distractor {
  /** 보기 (인라인 RichText) */
  text: string;
  /** 틀린 이유 (인라인 RichText, 한두 문장) */
  why: string;
}

/** O/X 퀴즈 */
export interface OxQuestion extends QuestionBase {
  type: 'ox';
  /** true = O(맞다), false = X(틀리다) */
  answer: boolean;
}

export type QuizQuestion = McqQuestion | OxQuestion;

/** 출력 맞추기 문제를 바꿔 볼 수 있는 코드 언어 (TypeScript 는 따로 두지 않고 JavaScript 로 쓴다) */
export type OutputLanguage = 'python' | 'javascript' | 'java' | 'kotlin';

/** 출력 맞추기 문제의 다른 언어 버전. 지정하지 않은 필드는 대표 언어 버전을 그대로 쓴다 */
export interface QuestionVariant {
  /** 그 언어로 새로 쓴 코드 (`language` 는 이 버전의 언어) */
  code: CodeSnippet;
  /** 이 코드의 실제 출력 — 'output' 태그 문제는 필수 */
  output?: string;
  /** 질문에 언어 이름이 들어 있거나 언어마다 묻는 말이 다를 때 */
  prompt?: RichText;
  /** 언어마다 정답 이유가 달라질 때 (출력 형식 차이 · 언어 특성) */
  explanation?: RichText;
  /** 오답 풀 문제: 출력 형식이 달라 정답 · 오답 보기가 바뀔 때 */
  correct?: string;
  distractors?: Distractor[];
  /** 고정 보기 문제: 보기 · 정답 인덱스가 바뀔 때 */
  choices?: string[];
  /** 고정 보기 문제의 정답 인덱스, O/X 문제의 정답 */
  answer?: number | boolean;
}

/* ------------------------------------------------------------------ */
/* 기술 면접 질문 카드                                                   */
/* ------------------------------------------------------------------ */

export interface InterviewCard {
  /** 예: 'cs-os-c01' */
  id: string;
  categoryId: string;
  difficulty: Difficulty;
  /** 면접관이 실제로 할 법한 질문 */
  question: string;
  /** 모범 답변 (RichText) — 면접에서 말하듯 3~6문장, 필요 시 bullet */
  answer: RichText;
  /** 답변에 반드시 들어가야 할 핵심 키워드 (3~6개) */
  keywords: string[];
  /** 예상 꼬리 질문 (1~3개) */
  followUps?: FollowUp[];
}

/** 예상 꼬리 질문과 답변 — 추가 꼬리 질문은 한 단계까지만 둔다 */
export interface FollowUp {
  /** 면접관이 이어서 할 법한 질문 */
  question: string;
  /** 답변 (RichText) — 말하듯 2~4문장, 본 답변을 반복하지 않고 한 걸음 더 들어간다 */
  answer: RichText;
  /** 이 답변에 이어질 추가 꼬리 질문 (0~2개, 그 안에는 더 두지 않음) */
  followUps?: Omit<FollowUp, 'followUps'>[];
}

/* ------------------------------------------------------------------ */
/* CS (기술 면접)                                                        */
/* ------------------------------------------------------------------ */

export type CsGroupId = 'fundamentals' | 'language' | 'framework' | 'web' | 'architecture' | 'practice' | 'case' | 'ai';

export interface CsCategory {
  id: string;
  group: CsGroupId;
  title: string;
  description: string;
  /** Ionicons 아이콘 이름 */
  icon: string;
  /** 이 카테고리를 주로 쓰는 코스. 없으면 백엔드 · 프론트엔드 공통 */
  track?: TrackSide;
  /** 프레임워크 카테고리(group 'framework')가 다루는 프레임워크 */
  framework?: FrameworkId;
}

/** 카테고리별 콘텐츠 파일(src/content/cs/<id>.ts)이 export 하는 형태 */
export interface CsCategoryContent {
  /** 이론 학습 레슨 (순서대로) — 없으면 이론 탭에서 '준비 중' */
  lessons?: CsLesson[];
  quiz: QuizQuestion[];
  cards: InterviewCard[];
}

/** CS 이론 학습 레슨 — 읽은 뒤 이 레슨에 연결된 퀴즈(QuizQuestion.lessonId)로 확인한다 */
export interface CsLesson {
  /** 전역 유일 ID. 예: 'cs-os-l01' */
  id: string;
  categoryId: string;
  title: string;
  /** 한두 문장 요약 (인라인 RichText) */
  summary: string;
  difficulty: Difficulty;
  /** 예상 읽기 시간 (분, 3~7) */
  minutes: number;
  /** 본문 (RichText, '###' 섹션: 왜 필요한가 → 핵심 개념 → 예시 · 코드 → 면접 포인트) */
  body: RichText;
  /** 핵심 정리 (인라인 RichText, 3~5개) */
  keyPoints: string[];
  /** 실전 사례(group 'case') 레슨의 개선 방향 정리 — 사례 레슨에는 필수, 다른 레슨에는 두지 않는다 */
  improvement?: CaseImprovement;
}

/* ------------------------------------------------------------------ */
/* 실전 사례 — 개선 방향 · 원리 · 고려 사항 (docs/CONTENT_GUIDE.md 3-2)     */
/* ------------------------------------------------------------------ */

/** 이 사례에서 그 개선 방향의 판단 — 적용함 · 일부만 효과(보조 · 조건부) · 이 병목에는 효과 없음 */
export type CaseFixFit = 'applied' | 'partial' | 'ineffective';

/** 개선 방향을 쓸 때 놓치기 쉬운 고려 사항 — 항목마다 인라인 문장 1~5개 */
export interface Considerations {
  /** 쓰지 말아야 할 때 · 적용 조건 */
  avoidWhen: string[];
  /** 쓰면 새로 생기는 문제(부작용) */
  sideEffects: string[];
  /** 실패 모드와 대응 — "증상 → 대응" 형태 */
  failureModes: string[];
  /** 무엇을 보고 이상을 알아차리는가 */
  monitoring: string[];
}

/** 병목 → 개선 방향 → 원리 한 줄 */
export interface CaseFix {
  /** 이 방향이 겨냥한 병목 (인라인) */
  bottleneck: string;
  /** 개선 방향 (인라인, 짧게) */
  direction: string;
  fit: CaseFixFit;
  /** 원리 — 왜 이 병목에 듣는가(효과 없음이면 왜 안 듣는가), 1~2문장 인라인 */
  principle: string;
  /** 같은 개선 방향을 정리한 공통 가이드 id (CaseGuide.id) — 고려 사항은 가이드에 한 번만 쓴다 */
  guide?: string;
  /** 공통 가이드가 없는 방향의 이 사례만의 고려 사항 (적용 · 일부 효과인데 guide 가 없으면 필수) */
  considerations?: Considerations;
}

/** 실전 사례 레슨의 개선 방향 정리 — 레슨 화면 · 웹 페이지에서 '면접에서 말하는 법' 앞에 보여 준다 */
export interface CaseImprovement {
  /** 문제 상황 한 줄 (인라인) */
  problem: string;
  /** 적용한 방향 1개 이상 + 효과가 없거나 일부만 듣는 후보 1개 이상 */
  fixes: CaseFix[];
}

/** 여러 사례에 반복되는 개선 방향(캐시 · 메시지 큐 · 읽기 복제본 …)을 한곳에 정리한 공통 가이드 — cs/case-guides.ts */
export interface CaseGuide {
  /** 전역 유일 id (화면 경로 /interview/guide/<id>). 예: 'cache' */
  id: string;
  /** 예: '캐시 도입' */
  title: string;
  /** 어떤 병목에 쓰는지 한두 문장 (인라인) */
  summary: string;
  /** 어떤 병목에 왜 듣는가 — 원리 (RichText, ### 없이 문단 · 목록) */
  principle: RichText;
  /** 효과가 없거나 오히려 나빠지는 병목 · 상황 (인라인, 1~5개) */
  notFor: string[];
  considerations: Considerations;
}

/* ------------------------------------------------------------------ */
/* 코드 리뷰                                                             */
/* ------------------------------------------------------------------ */

/* 개발자 코스 — 백엔드 · 프론트엔드 · 풀스택(둘 다) */
export type DevTrack = 'backend' | 'frontend' | 'fullstack';
/** 콘텐츠가 속하는 코스 (풀스택은 두 쪽을 모두 본다) */
export type TrackSide = 'backend' | 'frontend';

export type BackendFrameworkId = 'spring' | 'nest' | 'django';
export type FrontendFrameworkId = 'react' | 'vue';
export type FrameworkId = BackendFrameworkId | FrontendFrameworkId;

export type ReviewCategory =
  | 'performance' // 성능
  | 'security' // 보안
  | 'design' // 설계·구조
  | 'transaction' // 트랜잭션·데이터 정합성
  | 'error-handling' // 예외 처리
  | 'concurrency' // 동시성
  | 'readability' // 가독성·유지보수
  | 'testing' // 테스트
  | 'api-design' // API 설계
  | 'state' // 상태 관리 (프론트엔드)
  | 'accessibility'; // 웹 접근성 (프론트엔드)

export type Severity = 'critical' | 'major' | 'minor';

/** 개선 패턴 학습 카드 */
export interface ReviewPattern {
  /** 예: 'spring-p-n-plus-one' */
  id: string;
  framework: FrameworkId;
  /** 세부 프레임워크/라이브러리 표기 (예: 'Spring Data JPA', 'Express', 'Flask') */
  subFramework?: string;
  category: ReviewCategory;
  difficulty: Difficulty;
  /** 예: 'JPA N+1 문제' */
  title: string;
  /** 한 줄 요약 */
  summary: string;
  /** 문제 상황 설명 (RichText) */
  problem: RichText;
  /** 개선 전 코드 */
  before: CodeSnippet;
  /** 개선 후 코드 */
  after: CodeSnippet;
  /** 개선 포인트 설명 (RichText) */
  explanation: RichText;
  /** 코드 리뷰 시 확인할 체크리스트 (짧은 문장 3~5개) */
  checklist: string[];
}

/** 리뷰 실전 퀴즈에서 정답으로 제시되는 이슈 */
export interface ReviewIssue {
  /** 문제가 되는 라인 번호 (1부터, code.source 기준) */
  lines: number[];
  category: ReviewCategory;
  severity: Severity;
  /** 예: '반복문 안에서 지연 로딩으로 N+1 쿼리 발생' */
  title: string;
  /** 왜 문제인지 (RichText) */
  description: RichText;
  /** 어떻게 고치는지 (RichText) */
  suggestion: RichText;
}

export interface ReviewOption {
  text: string;
  correct: boolean;
}

/** 리뷰 실전 퀴즈 */
export interface ReviewChallenge {
  /** 예: 'spring-c01' */
  id: string;
  framework: FrameworkId;
  subFramework?: string;
  difficulty: Difficulty;
  /** 예: '주문 생성 API 리뷰' */
  title: string;
  /** 상황/요구사항 설명 (RichText) */
  context: RichText;
  /** 리뷰 대상 코드 */
  code: CodeSnippet;
  /** 정답 이슈 (2~4개) */
  issues: ReviewIssue[];
  /** '개선이 필요한 점을 모두 고르세요' 형태의 복수 선택 문항 */
  question: {
    prompt: string;
    /** 5~6개, 정답 2~4개 */
    options: ReviewOption[];
  };
  /** 베스트 개선안 코드 */
  improved: CodeSnippet;
  /** 총평 / 핵심 정리 (RichText) */
  summary: RichText;
}

/** 프레임워크별 콘텐츠 파일(src/content/review/<framework>.ts)이 export 하는 형태 */
export interface ReviewFrameworkContent {
  patterns: ReviewPattern[];
  challenges: ReviewChallenge[];
}

/*
 * 리뷰 콘텐츠의 다른 언어 버전 (예: Spring Boot 의 Kotlin 코드).
 * 코드는 반드시 새로 쓰고, 설명 필드는 그 언어에 맞게 달라지는 것만 덮어쓴다. 지정하지 않은 필드는 기본 언어 버전을 그대로 쓴다.
 */

export interface ReviewPatternVariant {
  before: CodeSnippet;
  after: CodeSnippet;
  title?: string;
  summary?: string;
  problem?: RichText;
  explanation?: RichText;
  checklist?: string[];
}

export interface ReviewIssueVariant {
  /** 이 언어 버전 code 기준 라인 번호 */
  lines: number[];
  title?: string;
  description?: RichText;
  suggestion?: RichText;
}

export interface ReviewChallengeVariant {
  code: CodeSnippet;
  improved: CodeSnippet;
  /** 기본 버전 issues 와 같은 순서 · 같은 개수 (채점 줄 번호가 언어마다 다르므로 필수) */
  issues: ReviewIssueVariant[];
  title?: string;
  context?: RichText;
  question?: ReviewChallenge['question'];
  summary?: RichText;
}

/** 다른 언어 버전 파일(src/content/review/<framework>-<language>.ts)이 export 하는 형태. 키는 패턴 · 챌린지 id */
export interface ReviewVariantContent {
  language: CodeLanguage;
  patterns: Record<string, ReviewPatternVariant>;
  challenges: Record<string, ReviewChallengeVariant>;
}

export interface ReviewFramework {
  id: FrameworkId;
  /** 백엔드 / 프론트엔드 코스 구분 */
  track: TrackSide;
  title: string;
  subtitle: string;
  /** 대표 언어 (코드 하이라이팅 기본값) */
  language: CodeLanguage;
  /** 대표 언어 외에 코드 예제를 함께 제공하는 언어 (예: Spring Boot → kotlin) */
  variants?: CodeLanguage[];
  icon: string;
  accent: string;
}

/* ------------------------------------------------------------------ */
/* 알고리즘                                                              */
/* ------------------------------------------------------------------ */

export interface AlgoTopic {
  /** 예: 'binary-search' */
  id: string;
  title: string;
  description: string;
  icon: string;
}

/** 토픽별 개념 정리 + 퀴즈 (src/content/algorithm/quiz-*.ts) */
export interface AlgoTopicContent {
  /** 개념 정리 (RichText, 코드 템플릿 포함 가능) */
  primer: RichText;
  questions: QuizQuestion[];
}

/** 알고리즘 예제 문제의 파라미터/반환 타입 */
export type ValueType =
  | 'int'
  | 'long'
  | 'double'
  | 'bool'
  | 'string'
  | 'int[]'
  | 'long[]'
  | 'double[]'
  | 'bool[]'
  | 'string[]'
  | 'int[][]'
  | 'string[][]';

export interface Param {
  name: string;
  type: ValueType;
}

export interface Signature {
  params: Param[];
  returns: ValueType;
}

export interface TestCase {
  /** 파라미터 순서대로의 값 (JSON 값) */
  input: unknown[];
  /** 기대 반환값 (JSON 값) */
  output: unknown;
}

/** 코딩 테스트 언어 — 알고리즘 구현 예제를 이 5개 언어로 제공한다 */
export type SolveLanguage = 'python' | 'java' | 'kotlin' | 'cpp' | 'javascript';

/**
 * 결과 비교 방식
 * - exact: 완전 일치 (기본)
 * - unordered: 반환 배열의 순서 무시 (1차원 배열에만 사용)
 * - float: 실수 오차 1e-6 허용
 */
export type CompareMode = 'exact' | 'unordered' | 'float';

/* ------------------------------------------------------------------ */
/* 알고리즘 유형별 구현 예제                                              */
/* ------------------------------------------------------------------ */

/** 구현 예제의 핵심 해설. 같은 내용이 언어마다 다른 줄에 있어 줄 번호를 언어별로 지정한다 */
export interface AlgoKeyPoint {
  /** 짧은 제목 (예: '탐색 범위', '중간값 오버플로') */
  title: string;
  /** 설명 (RichText) */
  explanation: RichText;
  /** 언어별로 강조할 줄 번호 (1부터) */
  lines: Record<SolveLanguage, number[]>;
}

/* ------------------------------------------------------------------ */
/* 동작 따라가기 — 입력 하나를 넣고 코드가 한 단계씩 실행되는 모습을 그림으로 */
/* (docs/CONTENT_GUIDE.md 6장, 순수 도우미 src/lib/trace.ts)             */
/* ------------------------------------------------------------------ */

/** 칸 · 노드 색 — 다이어그램과 같은 뜻: primary 지금 보는 것, success 확정 · 정답, warning 후보 · 비교 중, danger 탈락 · 충돌, muted 버린 범위 */
export type TraceTone = 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'muted';
export type TraceValue = string | number;
/** 색 → 그 색으로 칠할 대상 목록 */
export type TraceMarks<T> = Partial<Record<TraceTone, T[]>>;

/** 한 줄로 놓인 칸 — 배열 · 문자열 · 스택 · 큐 · 힙 · 해시 맵 */
export interface TraceArrayView {
  id: string;
  type: 'array';
  /** 그림 이름 (예: 'scores', '스택') */
  label?: string;
  values: TraceValue[];
  /** 칸 아래 글 — 기본은 인덱스(0부터). 해시 맵의 키처럼 인덱스가 아니면 values 와 같은 길이로, 숨기려면 [] */
  keys?: TraceValue[];
  /** 칠할 칸 (인덱스) */
  mark?: TraceMarks<number>;
  /** 칸을 가리키는 변수 — 이름 → 인덱스. 배열 길이와 같은 값은 '끝 다음 칸' */
  pointers?: Record<string, number>;
}

/** 표 — 2차원 DP · 격자 탐색 · 인접 행렬 */
export interface TraceGridView {
  id: string;
  type: 'grid';
  label?: string;
  rows: TraceValue[][];
  rowLabels?: TraceValue[];
  colLabels?: TraceValue[];
  /** 칠할 칸 [행, 열] (0부터) */
  mark?: TraceMarks<[number, number]>;
}

/** 그래프 · 트리 — 노드는 격자 위치(x 열 · y 행, 0부터, 소수 가능)에 놓는다 */
export interface TraceGraphView {
  id: string;
  type: 'graph';
  label?: string;
  nodes: { id: string; x: number; y: number; label?: string }[];
  edges: { from: string; to: string; label?: TraceValue }[];
  /** 방향 그래프 (화살표) */
  directed?: boolean;
  /** 칠할 노드 (id) */
  mark?: TraceMarks<string>;
  /** 칠할 간선 ('from-to') */
  edgeMark?: TraceMarks<string>;
  /** 노드 아래에 붙이는 값 (거리 · 진입 차수 · 부모) — 노드 id → 값 */
  notes?: Record<string, TraceValue>;
}

/** 변수 값 — 이름 = 값 */
export interface TraceVarsView {
  id: string;
  type: 'vars';
  label?: string;
  values: Record<string, TraceValue>;
  /** 칠할 변수 (이름) */
  mark?: TraceMarks<string>;
}

export type TraceView = TraceArrayView | TraceGridView | TraceGraphView | TraceVarsView;

/** 한 단계에서 달라지는 그림 상태 — `views` 의 같은 id 정의 위에 지정한 필드만 덮어쓴다 (앞 단계의 상태는 이어받지 않는다) */
export type TraceViewState =
  | Partial<Omit<TraceArrayView, 'id' | 'type'>>
  | Partial<Omit<TraceGridView, 'id' | 'type'>>
  | Partial<Omit<TraceGraphView, 'id' | 'type'>>
  | Partial<Omit<TraceVarsView, 'id' | 'type'>>;

export interface AlgoTraceStep {
  /** 이 단계에 실행되는 코드 구간 (`regions` 의 이름) */
  at: string;
  /** 지금 무슨 일이 왜 일어나는지 (인라인 RichText, 한두 문장) */
  text: string;
  /** 이 단계의 그림 상태 — 그림 id → 달라지는 필드 */
  state?: Record<string, TraceViewState>;
}

/** 구현 예제 하나를 작은 입력으로 따라가 보는 기록 */
export interface AlgoTrace {
  /** 따라가 볼 입력 (파라미터 순서, 작게) — `npm run validate` 가 이 입력으로 모든 언어 구현을 실행해 output 과 맞춰 본다 */
  input: unknown[];
  output: unknown;
  /** 코드 구간 — 이름 → 언어별 줄 번호(1부터). 반복문처럼 여러 단계가 같은 구간을 다시 가리킨다 */
  regions: Record<string, Record<SolveLanguage, number[]>>;
  /** 그림에 놓을 자료구조 (위에서 아래 순서) — 단계마다 바뀌지 않는 값을 여기에 둔다 */
  views: TraceView[];
  steps: AlgoTraceStep[];
}

/** 한 가지 접근 방식의 구현 예제 (5개 언어) */
export interface AlgoImplementation {
  /** 접근 방식 이름 (예: '반복문', '재귀', '정렬 + 투 포인터') */
  title: string;
  /** 이 구현의 특징 (인라인 RichText, 한두 문장) */
  summary: string;
  complexity: { time: string; space: string };
  /** 언어별 코드 — 모든 언어가 예제 문제의 solution 함수를 구현한다 */
  code: Record<SolveLanguage, string>;
  /** 핵심 구현 해설 (2~5개) */
  keyPoints: AlgoKeyPoint[];
  /** 동작 따라가기 — 작은 입력으로 코드가 한 단계씩 실행되는 모습 (그림 + 실행 중인 줄 + 설명) */
  trace?: AlgoTrace;
}

/** 유형의 예제 문제. 구현 예제가 모두 이 함수를 구현하고, tests 로 예제 코드를 실제로 실행해 검증한다 */
export interface AlgoPatternExample {
  /** 문제 설명 (RichText, 짧게) */
  description: RichText;
  signature: Signature;
  /** 화면에 보여주는 입출력 예 (1~3개) */
  examples: TestCase[];
  /** 검증용 테스트 (5개 이상, 화면에는 보이지 않음 — npm run validate 가 모든 언어로 실행) */
  tests: TestCase[];
  compare?: CompareMode;
}

/** 알고리즘 토픽에서 자주 출제되는 문제 유형 (algorithm/patterns/<id>.ts, 파일 1개 = 유형 1개) */
export interface AlgoPattern {
  /** 토픽 id 로 시작하는 kebab-case. 예: 'binary-search-lower-bound' */
  id: string;
  topicId: string;
  /** 토픽 안에서의 순서 (1부터) */
  order: number;
  title: string;
  /** 한 줄 요약 */
  summary: string;
  difficulty: Difficulty;
  /** 이 유형을 알아보는 신호 — 문제에 이런 표현 · 조건이 보이면 (인라인 RichText, 2~4개) */
  whenToUse: string[];
  /** 접근 방법 (RichText) */
  approach: RichText;
  example: AlgoPatternExample;
  /** 구현 예제 (변형이 있으면 2~3개, 없으면 1개) */
  implementations: AlgoImplementation[];
  /** 자주 하는 실수 (인라인 RichText) */
  pitfalls?: string[];
  /** 관련 개념 퀴즈 id */
  quizIds?: string[];
}

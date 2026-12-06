/**
 * 실전 사례 개선 방향(CsLesson.improvement) 표시 규칙 — 앱 화면과 웹 정적 페이지(scripts/lib/prerender.ts)가 함께 쓴다.
 * 순수 함수만 둔다 (React · 저장소 없음).
 */
import type { CaseFix, CaseFixFit, CaseGuide, Considerations } from './types';

/** 사례 레슨 본문에서 개선 방향 정리를 끼워 넣는 자리 — 이 소제목 앞 */
export const CASE_INSERT_BEFORE = '면접에서 말하는 법';

/** 개선 방향 모음 화면 · 웹 페이지의 소개 문단 (인라인) */
export const GUIDES_INTRO =
  '캐시 · 메시지 큐 · 읽기 복제본처럼 여러 실전 사례에서 반복해서 쓰는 개선 방향을 한곳에 정리했습니다. 방향마다 **어떤 병목에 왜 효과가 있는지**, 효과가 없는 경우, 쓸 때 놓치기 쉬운 **고려 사항**(쓰지 말아야 할 때 · 새로 생기는 문제 · 실패 모드와 대응 · 이상을 알아차리는 지표)과 그 방향을 다룬 사례를 함께 볼 수 있습니다.';

export const CASE_FIT_LABEL: Record<CaseFixFit, string> = {
  applied: '적용',
  partial: '일부 효과',
  ineffective: '효과 없음',
};

/** 고려 사항 항목 — 화면에 이 순서 · 이름으로 보인다 */
export const CONSIDERATION_GROUPS: { key: keyof Considerations; label: string }[] = [
  { key: 'avoidWhen', label: '쓰지 말아야 할 때' },
  { key: 'sideEffects', label: '새로 생기는 문제' },
  { key: 'failureModes', label: '실패 모드와 대응' },
  { key: 'monitoring', label: '이상을 알아차리는 지표' },
];

/**
 * 사례 레슨 본문을 '### 면접에서 말하는 법' 앞뒤로 나눈다. 개선 방향 정리는 그 사이에 보여 준다.
 * 소제목이 없으면 본문 전체가 앞쪽이다.
 */
export function splitCaseBody(body: string): [string, string] {
  const m = new RegExp(`^###\\s+${CASE_INSERT_BEFORE}`, 'm').exec(body);
  if (!m) return [body, ''];
  return [body.slice(0, m.index).replace(/\s+$/, ''), body.slice(m.index)];
}

/** 레슨에 보여 줄 고려 사항 묶음 하나 */
export interface ConsiderationTarget {
  /** 제목 — 이 사례만의 고려 사항이면 개선 방향, 공통 가이드의 것이면 가이드 이름 */
  title: string;
  /** 공통 가이드에서 가져온 고려 사항이면 true */
  fromGuide: boolean;
  /** 관련 공통 가이드 (있으면 링크) */
  guide?: CaseGuide;
  considerations: Considerations;
}

/**
 * 고려 사항을 보여 줄 개선 방향 — 효과 없음은 빼고, 이 사례만의 고려 사항이 있으면 그것을, 없으면 공통 가이드의 것을 쓴다.
 * 공통 가이드만 가리키는 방향이 여럿이면 그 가이드는 한 번만 보여 준다.
 */
export function considerationTargets(fixes: CaseFix[], guides: Record<string, CaseGuide>): ConsiderationTarget[] {
  const shownGuides = new Set<string>();
  const out: ConsiderationTarget[] = [];
  for (const fix of fixes) {
    if (fix.fit === 'ineffective') continue;
    const guide = fix.guide ? guides[fix.guide] : undefined;
    if (fix.considerations) {
      out.push({ title: fix.direction, fromGuide: false, guide, considerations: fix.considerations });
    } else if (guide && !shownGuides.has(guide.id)) {
      shownGuides.add(guide.id);
      out.push({ title: guide.title, fromGuide: true, guide, considerations: guide.considerations });
    }
  }
  return out;
}

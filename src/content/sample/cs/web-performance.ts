// 공개 저장소용 샘플 콘텐츠 — `npm run content:sample` 로 생성. 전체 콘텐츠는 비공개 저장소에 있습니다.
import type { CsCategoryContent } from '@/content/types';

const content: CsCategoryContent = {
  quiz: [
    {
      id: 'cs-web-performance-q01',
      categoryId: 'web-performance',
      type: 'mcq',
      difficulty: 1,
      prompt: '현재 Google이 정의한 **Core Web Vitals** 세 지표의 조합으로 옳은 것은?',
      correct: '`LCP` · `INP` · `CLS`',
      distractors: [
        {
          text: '`LCP` · `FID` · `CLS`',
          why: '2024년 3월 이전의 조합입니다. FID는 첫 번째 상호작용의 입력 지연만 쟀고, 페이지를 쓰는 동안의 모든 상호작용을 보는 **INP**로 대체되었습니다.',
        },
        {
          text: '`FCP` · `TTI` · `CLS`',
          why: 'FCP는 원인을 좁히는 보조 지표입니다. TTI(Time to Interactive)는 페이지가 안정적으로 반응하기까지의 시간인데, 측정 편차가 커서 Lighthouse 점수 계산에서도 빠졌습니다. 둘 다 Core Web Vitals가 아닙니다.',
        },
        {
          text: '`TTFB` · `INP` · `TBT`',
          why: 'TTFB는 서버 응답을 보는 보조 지표이고, TBT는 실험실 도구에서 INP 대신 보는 지표입니다. 로딩은 LCP, 시각적 안정성은 CLS가 대표합니다.',
        },
        {
          text: '`LCP` · `TBT` · `CLS`',
          why: 'TBT는 클릭이 없는 실험실 환경에서 반응성을 짐작하려고 쓰는 대체 지표입니다. Core Web Vitals의 반응성 지표는 실제 상호작용을 재는 INP입니다.',
        },
        {
          text: '`FCP` · `INP` · `CLS`',
          why: 'FCP는 첫 콘텐츠가 그려진 시점이라 핵심 콘텐츠가 보였는지를 대표하지 못합니다. 로딩 지표는 가장 큰 콘텐츠가 그려진 시점인 LCP입니다.',
        },
        {
          text: '`LCP` · `INP` · `TTFB`',
          why: 'TTFB는 서버가 첫 바이트를 보내기까지의 시간으로, LCP가 늦은 원인을 좁히는 보조 지표입니다. 시각적 안정성을 대표하는 지표는 CLS입니다.',
        },
      ],
      explanation: `Core Web Vitals는 사용자 경험의 세 축을 하나씩 대표하는 지표입니다.

| 지표 | 보는 것 | '좋음' 기준 |
| --- | --- | --- |
| LCP (Largest Contentful Paint) | 로딩: 화면에서 가장 큰 이미지·텍스트 블록이 그려진 시점 | 2.5초 이하 |
| INP (Interaction to Next Paint) | 반응성: 클릭·탭·키 입력 후 다음 화면이 그려지기까지 | 200ms 이하 |
| CLS (Cumulative Layout Shift) | 시각적 안정성: 예상치 못한 레이아웃 이동 | 0.1 이하 |

INP는 2024년 3월부터 Core Web Vitals의 반응성 지표가 되었고, 페이지를 쓰는 동안 일어난 클릭 · 탭 · 키 입력을 모두 봅니다.

> 판정은 실제 사용자 데이터의 **75번째 백분위(p75)** 기준입니다. 평균이 좋아도 느린 기기 사용자 25%가 나쁘면 통과하지 못합니다.`,
      tags: [
        'core-web-vitals',
        'LCP',
        'INP',
        'CLS',
      ],
    },
    {
      id: 'cs-web-performance-q02',
      categoryId: 'web-performance',
      type: 'mcq',
      difficulty: 1,
      prompt: '기사 페이지를 열면 본문이 먼저 보이다가, 대표 이미지가 로드되는 순간 본문 전체가 아래로 밀려납니다. 이 현상을 줄이는 방법으로 가장 적절한 것은?',
      code: {
        language: 'html',
        source: `<article>
  <h1>개발자 컨퍼런스 후기</h1>
  <img src="/images/conference.jpg" alt="발표장 전경" />
  <p>올해 컨퍼런스에서는 ...</p>
</article>`,
      },
      correct: '`img`에 `width`·`height` 속성을 지정해 이미지 자리를 확보한다',
      distractors: [
        {
          text: '이미지에 `loading="lazy"`를 추가해 스크롤 시점에 받게 한다',
          why: '로딩 시점만 늦출 뿐 자리를 확보하지 않아, 이미지가 도착하는 순간 본문이 밀리는 것은 같습니다. 오히려 스크롤 중에 밀림이 생길 수 있습니다.',
        },
        {
          text: '이미지를 WebP로 바꿔 파일을 줄이고 더 빨리 로드되게 한다',
          why: '파일이 작아져 더 빨리 도착할 뿐, 크기를 모르는 동안 높이가 0인 것은 같아 도착하는 순간 본문이 밀립니다.',
        },
        {
          text: '이미지 서버 출처에 `preconnect`를 걸어 연결을 앞당긴다',
          why: '연결 시간을 줄여 이미지를 조금 일찍 받을 뿐, 도착하는 순간 본문이 밀리는 것은 막지 못합니다.',
        },
        {
          text: '이미지에 `decoding="async"`를 추가해 디코딩이 본문을 막지 않게 한다',
          why: '이미지 디코딩이 다른 작업을 덜 막게 하는 힌트일 뿐, 이미지가 차지할 자리를 미리 알려 주지는 않습니다.',
        },
        {
          text: '이미지를 `opacity: 0`으로 숨겼다가 로드되면 서서히 나타나게 한다',
          why: '투명하게 숨겨도 크기를 모르는 동안 높이는 0이라, 로드되는 순간 아래 본문이 밀리는 것은 같습니다.',
        },
        {
          text: '본문 `p`에 `min-height`를 지정해 본문 높이를 미리 고정해 둔다',
          why: '본문의 높이를 정해도 이미지 자리는 비어 있지 않아, 이미지가 들어오면 그 아래 본문이 통째로 밀려납니다. 자리는 이미지 자신에게 확보해야 합니다.',
        },
      ],
      explanation: `이미지 크기를 모르면 브라우저는 처음에 이미지 높이를 0으로 두고 레이아웃을 끝냅니다. 이미지가 도착해 높이가 정해지는 순간 아래 본문이 밀려나고, 이것이 **CLS(Cumulative Layout Shift)**를 키웁니다.

\`\`\`html
<img src="/images/conference.jpg" alt="발표장 전경" width="1200" height="675" />
\`\`\`

\`width\`·\`height\` 속성이 있으면 브라우저가 가로세로 비율을 미리 계산해, CSS로 \`width: 100%; height: auto;\`를 줘도 비율에 맞는 자리를 먼저 비워 둡니다. CSS \`aspect-ratio\`로 지정해도 같습니다.

> 광고·임베드·늦게 받는 배너도 \`min-height\`로 자리를 잡아 두고, 사용자 동작 없이 기존 콘텐츠 위에 요소를 끼워 넣지 않아야 합니다.`,
      tags: [
        'CLS',
        'image',
      ],
    },
  ],
  cards: [
    {
      id: 'cs-web-performance-c01',
      categoryId: 'web-performance',
      difficulty: 1,
      question: 'Core Web Vitals의 세 지표를 설명하고, 각각 어떻게 개선하는지 말해주세요.',
      answer: `Core Web Vitals는 로딩, 반응성, 시각적 안정성을 대표하는 세 지표로, 실제 사용자 데이터의 **75번째 백분위**로 판정합니다.

- **LCP**: 화면에서 가장 큰 이미지나 텍스트 블록이 그려지는 시점으로, 2.5초 이하가 좋음입니다. 서버 응답(TTFB)을 줄이고, LCP 이미지는 지연 로딩하지 않고 \`fetchpriority="high"\`나 preload로 일찍 받고, 렌더링을 막는 CSS·JS를 줄입니다.
- **INP**: 클릭·탭·키 입력 후 다음 화면이 그려지기까지의 시간으로, 200ms 이하가 좋음입니다. 2024년 3월 FID(First Input Delay, 첫 입력의 대기 시간만 재던 지표)를 대체했습니다. 50ms를 넘는 긴 작업(Long Task)을 쪼개고 무거운 연산은 별도 스레드인 Web Worker로 옮깁니다.
- **CLS**: 예상치 못한 레이아웃 이동의 누적 점수로, 0.1 이하가 좋음입니다. 이미지·광고 자리를 미리 확보하고, 폰트 교체로 인한 밀림을 줄입니다.

실무에서는 Chrome의 실험실 측정 도구인 Lighthouse로 원인을 찾고, 개선 효과는 RUM(실제 사용자 브라우저에서 지표를 모으는 방식)이나 Search Console 같은 필드 데이터로 확인합니다.`,
      keywords: [
        'LCP (로딩)',
        'INP (반응성, FID 대체)',
        'CLS (시각적 안정성)',
        '75번째 백분위',
        '필드 데이터',
      ],
      followUps: [
        {
          question: 'Lighthouse 점수가 높은데도 Core Web Vitals가 나쁠 수 있는 이유는 무엇인가요?',
          answer: 'Lighthouse는 정해진 기기·네트워크 조건에서 페이지를 한 번 로드해 본 실험실 결과이고, Core Web Vitals 판정은 실제 사용자 데이터의 p75이기 때문입니다. 실제 사용자는 더 느린 휴대폰과 회선을 쓰고, 로그인 상태나 쿠키 동의 배너처럼 측정 환경에 없던 화면을 보며, 로드 이후 필터·메뉴를 조작하면서 INP와 CLS가 쌓입니다. 특히 Lighthouse는 클릭이 없어 INP를 재지 못하고 TBT(긴 작업이 메인 스레드를 막은 시간의 합)로 대신 보므로, 로드 뒤의 상호작용 문제는 놓치기 쉽습니다.',
          followUps: [
            {
              question: '개선을 배포했는데 Search Console 보고서가 바로 좋아지지 않는 이유는 무엇인가요?',
              answer: 'Search Console이 쓰는 CrUX(Chrome 실사용자 경험 보고서) 데이터는 최근 28일 동안 모은 값을 p75로 집계하므로, 배포 뒤에도 한동안 이전 기간의 데이터가 섞여 조금씩 반영됩니다. 그래서 배포 효과는 RUM으로 배포 전후를 바로 비교하고, Search Console은 몇 주에 걸쳐 추이를 확인합니다.',
            },
          ],
        },
        {
          question: 'FID가 INP로 바뀐 이유는 무엇인가요?',
          answer: 'FID는 첫 번째 입력 한 번의 입력 지연, 즉 핸들러가 시작되기까지 기다린 시간만 쟀기 때문에 체감 반응성을 제대로 나타내지 못했습니다. 핸들러 실행이 오래 걸리거나 그 뒤 화면 갱신이 늦는 문제, 첫 입력 이후의 상호작용은 전혀 반영되지 않아, FID는 좋음인데 실제로는 버벅이는 사이트가 많았습니다. INP는 방문하는 동안의 클릭·탭·키 입력을 모두 보고, 입력 지연·처리 시간·표시 지연을 합친 시간 중 가장 느린 편의 값을 대표값으로 삼습니다.',
        },
        {
          question: 'CLS 점수는 어떻게 계산되나요?',
          answer: '레이아웃 이동 하나의 점수는 영향 비율 × 거리 비율입니다. 영향 비율은 움직인 요소가 이동 전후에 차지한 영역을 합친 크기가 뷰포트의 몇 %인지, 거리 비율은 가장 많이 움직인 거리가 뷰포트의 긴 변의 몇 %인지입니다. 이 점수를 이동 사이 간격이 1초 미만이고 전체 길이가 5초 이내인 묶음(세션 윈도)으로 더하고, 그중 합이 가장 큰 묶음이 CLS가 됩니다. 예를 들어 세로 화면에서 뷰포트 절반을 차지하는 요소가 높이의 25%만큼 밀리면 0.75 × 0.25 = 0.1875입니다.',
          followUps: [
            {
              question: 'transform으로 움직이는 애니메이션도 CLS에 잡히나요?',
              answer: '잡히지 않습니다. 레이아웃 이동은 요소의 레이아웃상 시작 위치가 바뀔 때만 기록되므로 `transform`으로 움직이는 애니메이션은 들어가지 않습니다. 반대로 `top`·`margin`·`height`를 애니메이션하면 사용자 입력 없이 진행될 때 매 프레임 이동으로 잡힐 수 있어, 움직임은 `transform`으로 구현합니다.',
            },
          ],
        },
      ],
    },
  ],
};

export default content;

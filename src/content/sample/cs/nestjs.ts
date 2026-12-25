// 공개 저장소용 샘플 콘텐츠 — `npm run content:sample` 로 생성. 전체 콘텐츠는 비공개 저장소에 있습니다.
import type { CsCategoryContent } from '@/content/types';

const content: CsCategoryContent = {
  quiz: [
    {
      id: 'cs-nestjs-q01',
      categoryId: 'nestjs',
      type: 'mcq',
      difficulty: 1,
      prompt: 'Node.js의 실행 모델에 대한 설명으로 옳은 것은?',
      correct: 'JS는 메인 스레드에서 실행되고, 파일 I/O 등 일부 작업만 libuv 스레드 풀이 처리한다',
      distractors: [
        {
          text: 'Java 서블릿처럼 요청마다 스레드를 하나씩 배정해 JavaScript 코드를 병렬로 실행한다',
          why: '요청마다 스레드를 배정하는 것은 서블릿(Java의 웹 요청 처리 표준 API)을 실행하는 Tomcat 같은 스레드 기반 서버의 모델입니다. Node.js는 모든 요청의 JS 코드를 메인 스레드 하나에서 번갈아 실행합니다.',
        },
        {
          text: '네트워크 소켓 I/O도 libuv 스레드 풀(기본 4개)에서 처리하므로 동시 연결이 4개로 제한된다',
          why: '네트워크 I/O는 스레드 풀이 아니라 OS의 비동기 I/O 기능(epoll, kqueue 등)으로 처리하므로, 동시 연결 수가 스레드 수에 묶이지 않습니다.',
        },
        {
          text: '`async` 함수로 작성하면 내부의 동기 연산도 libuv 스레드 풀로 넘어가 따로 실행된다',
          why: '`async`는 함수가 Promise를 반환하게 할 뿐입니다. 안의 동기 연산은 여전히 메인 스레드에서 실행되어 이벤트 루프를 막습니다.',
        },
        {
          text: '`setTimeout` 콜백은 타이머 전용 스레드에서 실행되어 메인 스레드를 막지 않는다',
          why: '타이머가 만료되면 콜백은 이벤트 루프의 timers 페이즈에서 메인 스레드가 실행합니다. 콜백이 오래 걸리면 똑같이 다른 요청을 막습니다.',
        },
        {
          text: '`UV_THREADPOOL_SIZE`를 늘리면 직접 작성한 JS 연산도 여러 스레드에 나뉘어 실행된다',
          why: '이 값은 libuv가 맡는 파일 I/O · 일부 crypto 같은 작업의 스레드 수만 바꿉니다. 개발자가 작성한 JS 코드는 스레드 풀에서 실행되지 않습니다.',
        },
        {
          text: '런타임 전체가 스레드 하나로 동작하므로, 비동기 파일 읽기도 메인 스레드가 끝날 때까지 기다린다',
          why: 'JS 실행만 메인 스레드 하나일 뿐 런타임 전체가 단일 스레드는 아닙니다. 비동기 파일 읽기는 libuv 스레드 풀이 처리하고, 메인 스레드는 그동안 다른 콜백을 실행합니다.',
        },
      ],
      explanation: `Node.js는 **JavaScript를 메인 스레드 하나(이벤트 루프)에서 실행**하지만, 런타임 전체가 단일 스레드인 것은 아닙니다.

- 네트워크 I/O: OS의 비동기 I/O 기능(epoll, kqueue 등)으로 처리합니다. 스레드 풀을 쓰지 않으므로 수많은 연결을 동시에 다룰 수 있습니다.
- 파일 I/O, \`dns.lookup\`, \`crypto.pbkdf2\` 같은 일부 crypto, \`zlib\` 비동기 API: **libuv 스레드 풀**(기본 4개, \`UV_THREADPOOL_SIZE\`로 조정)에서 처리합니다.`,
      tags: [
        'nodejs',
        'libuv',
        'thread-pool',
      ],
    },
    {
      id: 'cs-nestjs-q02',
      categoryId: 'nestjs',
      type: 'ox',
      difficulty: 1,
      prompt: 'Express 요청 핸들러 안에서 `fs.readFileSync()`로 큰 파일을 읽으면, 읽는 동안 같은 프로세스의 다른 요청 처리도 멈춘다.',
      answer: true,
      explanation: `\`readFileSync\` 같은 **동기(Sync) API는 작업이 끝날 때까지 이벤트 루프를 붙잡습니다.** JavaScript를 실행하는 스레드가 하나뿐이라, 그동안 같은 프로세스에 들어온 다른 요청의 콜백은 하나도 실행되지 못합니다.

- 요청 처리 중에는 \`fs.promises.readFile\` 같은 비동기 API나 \`fs.createReadStream\` 스트림을 씁니다.
- 서버 시작 시 설정 파일을 한 번 읽는 정도는 동기 API를 써도 괜찮습니다.`,
      tags: [
        'nodejs',
        'blocking',
      ],
    },
  ],
  cards: [
    {
      id: 'cs-nestjs-c01',
      categoryId: 'nestjs',
      difficulty: 1,
      question: 'Node.js는 싱글 스레드인데 어떻게 많은 요청을 동시에 처리하나요?',
      answer: `JavaScript 코드는 메인 스레드 하나에서 실행되지만, **I/O는 논블로킹으로 처리해 기다리는 동안 다른 요청을 처리**하기 때문입니다.

- 네트워크 I/O는 OS의 비동기 I/O 기능(epoll, kqueue 등)에 맡깁니다. 파일 I/O나 일부 crypto 작업은 Node.js의 비동기 I/O 라이브러리인 **libuv의 스레드 풀**(기본 4개)이 처리합니다.
- 작업이 끝나면 콜백이 큐에 들어가고, **이벤트 루프**가 콜 스택이 비었을 때 하나씩 실행합니다.

그래서 DB 조회나 외부 API 호출처럼 대기 시간이 대부분인 **I/O 바운드 API 서버**에 잘 맞습니다. 반대로 CPU를 오래 쓰는 동기 연산은 이벤트 루프를 막아 모든 요청을 지연시키므로, 워커 스레드나 별도 작업 큐(작업을 쌓아 두면 다른 프로세스가 꺼내 처리하는 구조)로 분리해야 합니다.`,
      keywords: [
        '이벤트 루프',
        '논블로킹 I/O',
        'libuv 스레드 풀',
        'I/O 바운드',
        'CPU 바운드 주의',
      ],
      followUps: [
        {
          question: 'libuv 스레드 풀은 어떤 작업에 사용되나요?',
          answer: '운영체제 차원에서 논블로킹으로 처리하기 어렵거나 CPU를 오래 쓰는 작업에 씁니다. 대표적으로 `fs`의 비동기 API, `dns.lookup`, `crypto.pbkdf2` · `crypto.scrypt`(비밀번호 해시 함수) 같은 비동기 crypto, `zlib`의 비동기 압축이 있습니다. 네트워크 소켓은 epoll · kqueue로 준비 여부를 감시할 수 있어 풀을 쓰지 않습니다. 주의할 점은 이 작업들이 기본 4개 스레드를 함께 나눠 쓴다는 것으로, 해시 계산이 몰리면 상관없어 보이는 파일 읽기까지 대기열에서 기다리게 됩니다.',
          followUps: [
            {
              question: '`dns.lookup`이 스레드 풀을 쓴다는 점이 실무에서 왜 문제가 되나요?',
              answer: 'HTTP 클라이언트는 기본적으로 `dns.lookup`으로 호스트 이름을 풀기 때문에, 풀이 해시 계산이나 파일 작업으로 꽉 차 있으면 외부 API 호출이 DNS 단계에서 밀립니다. 이럴 땐 프로세스 시작 시점의 환경 변수로 `UV_THREADPOOL_SIZE`를 늘리거나, DNS 결과를 캐싱하거나, 네트워크로 질의해 풀을 쓰지 않는 `dns.resolve` 계열을 검토합니다.',
            },
          ],
        },
        {
          question: '운영 중에 이벤트 루프가 막히고 있는지는 어떻게 확인하나요?',
          answer: '이벤트 루프 지연(event loop lag, 콜백이 제때 실행되지 못하고 밀린 시간)을 지표로 봅니다. `perf_hooks.monitorEventLoopDelay()`로 지연 분포를, `performance.eventLoopUtilization()`으로 루프가 쉬지 않고 일한 비율을 수집합니다. 그리고 p99 지연(측정값의 99%가 이보다 짧은 값)에 알림을 겁니다. 특정 API만이 아니라 모든 API의 응답 시간이 함께 튀고, 코어 하나만 CPU 100%에 붙어 있다면 블로킹을 의심합니다.',
          followUps: [
            {
              question: '루프를 막는 함수는 어떻게 찾아내나요?',
              answer: '`node --cpu-prof`로 CPU 프로파일을 남기거나 `--inspect`로 DevTools를 붙여 플레임 그래프(함수 호출별 CPU 시간을 막대로 쌓은 그림)를 봅니다. 메인 스레드에서 폭이 넓게 이어지는 동기 호출이 범인으로, 큰 `JSON.parse`, 백트래킹(실패하면 되돌아가 다시 맞춰 보는 동작)이 심한 정규식, Sync API 호출이 자주 나옵니다.',
            },
          ],
        },
      ],
    },
  ],
};

export default content;

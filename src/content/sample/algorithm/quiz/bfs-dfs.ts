// 공개 저장소용 샘플 콘텐츠 — `npm run content:sample` 로 생성. 전체 콘텐츠는 비공개 저장소에 있습니다.
import type { AlgoTopicContent } from '@/content/types';

const content: AlgoTopicContent = {
  primer: `### 핵심 개념
- **DFS(깊이 우선 탐색)**: 한 갈래로 끝까지 들어갔다가, 막히면 되돌아와 다른 갈래로 갑니다. 재귀나 스택으로 구현합니다.
- **BFS(너비 우선 탐색)**: 시작점에서 가까운 정점부터 차례로 방문합니다. 큐로 구현합니다.`,
  questions: [
    {
      id: 'algo-bfs-dfs-q01',
      categoryId: 'bfs-dfs',
      type: 'mcq',
      difficulty: 1,
      prompt: '가중치가 없는 미로에서 출발 칸부터 도착 칸까지의 **최소 이동 횟수**를 구하려고 합니다. 가장 적합한 방법은?',
      correct: 'BFS로 탐색하며 칸마다 시작점에서의 거리를 기록한다',
      distractors: [
        {
          text: 'DFS로 탐색하다가 처음 도착했을 때의 이동 횟수를 답으로 한다',
          why: 'DFS는 한 방향으로 끝까지 들어가므로, 처음 찾은 경로가 멀리 돌아가는 경로일 수 있습니다. 처음 도착한 거리가 최단이라는 보장은 BFS에만 있습니다.',
        },
        {
          text: '모든 칸 쌍에 대해 플로이드-워셜을 수행한다',
          why: '답은 맞지만 칸 수 V에 대해 O(V^3)입니다. 100 × 100 격자만 돼도 V = 10,000이라 10^12번의 연산이 필요해 너무 느립니다.',
        },
        {
          text: '칸들을 좌표 순으로 정렬한 뒤 이분 탐색한다',
          why: '정렬과 이분 탐색은 정렬된 값에서 위치를 찾는 방법일 뿐, 벽을 피해 이동하는 경로와는 관계가 없습니다.',
        },
        {
          text: 'DFS로 가능한 모든 경로를 끝까지 탐색해 가장 짧은 것을 고른다',
          why: '답은 맞지만 경로의 수가 격자 크기에 따라 지수적으로 늘어나, 격자가 조금만 커져도 시간 초과가 납니다.',
        },
        {
          text: '매 칸에서 도착 칸과 가까워지는 방향으로만 이동한다',
          why: '벽 때문에 도착 칸에서 멀어지는 쪽으로 돌아가야 하는 미로가 많습니다. 이 방법은 막다른 길에 갇히거나 최단이 아닌 경로를 고를 수 있습니다.',
        },
        {
          text: '유니온 파인드로 출발 칸과 도착 칸이 연결되었는지 확인한다',
          why: '유니온 파인드는 두 칸이 연결되어 있는지만 알려 줄 뿐, 몇 번 이동해야 도착하는지는 알 수 없습니다.',
        },
      ],
      explanation: `BFS는 시작점에서 거리 1인 칸, 거리 2인 칸… 순서로 방문하므로 **처음 도착한 순간의 거리가 곧 최단 거리**입니다. 각 칸을 한 번씩만 방문하므로 O(NM)입니다.

이 성질은 모든 이동 비용이 같을 때 성립하므로, 가중치 없는 미로의 최소 이동 횟수에 딱 맞습니다.`,
      tags: [
        '접근법 선택',
        '최단 거리',
      ],
    },
    {
      id: 'algo-bfs-dfs-q02',
      categoryId: 'bfs-dfs',
      type: 'mcq',
      difficulty: 1,
      prompt: '다음 BFS 코드의 출력 결과는?',
      code: {
        language: 'python',
        source: `from collections import deque

graph = {1: [2, 3], 2: [4], 3: [4, 5], 4: [], 5: []}
visited = {1}
q = deque([1])
order = []
while q:
    v = q.popleft()
    order.append(v)
    for nxt in graph[v]:
        if nxt not in visited:
            visited.add(nxt)
            q.append(nxt)
print(order)`,
      },
      output: '[1, 2, 3, 4, 5]',
      correct: '`[1, 2, 3, 4, 5]`',
      distractors: [
        {
          text: '`[1, 2, 4, 3, 5]`',
          why: '재귀 DFS의 방문 순서입니다. 2를 꺼낸 뒤 4를 넣지만 큐에는 3이 먼저 들어 있으므로, 3이 4보다 먼저 나옵니다.',
        },
        {
          text: '`[1, 3, 5, 4, 2]`',
          why: '스택으로 구현한 반복 DFS의 방문 순서입니다. `popleft()`는 큐의 앞에서 꺼내므로 먼저 넣은 2가 3보다 먼저 나옵니다.',
        },
        {
          text: '`[1, 2, 3, 5, 4]`',
          why: '4는 2를 처리할 때 이미 큐에 들어가, 3을 처리하며 넣은 5보다 앞에 있습니다. 큐는 넣은 순서대로 꺼내므로 4가 5보다 먼저 나옵니다.',
        },
        {
          text: '`[1, 3, 2, 5, 4]`',
          why: '이웃을 거꾸로 넣었을 때의 순서입니다. 이 코드는 `graph[v]`에 적힌 순서대로 넣으므로 1의 이웃 중 2가 먼저 큐에 들어갑니다.',
        },
        {
          text: '`[1, 2, 3, 4, 4, 5]`',
          why: '방문 확인 없이 넣었을 때의 결과입니다. 이 코드는 넣을 때 `visited`에 추가하므로, 3을 처리할 때 4는 이미 방문 표시가 되어 다시 들어가지 않습니다.',
        },
      ],
      explanation: `BFS는 큐에 들어간 순서대로 꺼냅니다.

1. 1을 꺼내 2, 3을 넣습니다. → 큐: 2, 3
2. 2를 꺼내 4를 넣습니다. → 큐: 3, 4
3. 3을 꺼냅니다. 4는 이미 방문 표시가 되어 있으니 5만 넣습니다. → 큐: 4, 5
4. 4와 5를 차례로 꺼냅니다.

따라서 방문 순서는 1, 2, 3, 4, 5입니다.

> BFS는 시작점에서 가까운 정점부터 방문합니다. 1에서 2 · 3은 거리 1, 4 · 5는 거리 2입니다.`,
      variants: {
        java: {
          code: {
            language: 'java',
            source: `int[][] graph = {{}, {2, 3}, {4}, {4, 5}, {}, {}};
boolean[] visited = new boolean[6];
visited[1] = true;
Deque<Integer> q = new ArrayDeque<>();
q.add(1);
List<Integer> order = new ArrayList<>();
while (!q.isEmpty()) {
    int v = q.poll();
    order.add(v);
    for (int nxt : graph[v]) {
        if (!visited[nxt]) {
            visited[nxt] = true;
            q.add(nxt);
        }
    }
}
System.out.println(order);`,
          },
          output: '[1, 2, 3, 4, 5]',
          distractors: [
            {
              text: '`[1, 2, 4, 3, 5]`',
              why: '재귀 DFS의 방문 순서입니다. 2를 꺼낸 뒤 4를 넣지만 큐에는 3이 먼저 들어 있으므로, 3이 4보다 먼저 나옵니다.',
            },
            {
              text: '`[1, 3, 5, 4, 2]`',
              why: '스택으로 구현한 반복 DFS의 방문 순서입니다. `add`는 큐의 뒤에 넣고 `poll()`은 앞에서 꺼내므로 먼저 넣은 2가 3보다 먼저 나옵니다.',
            },
            {
              text: '`[1, 2, 3, 5, 4]`',
              why: '4는 2를 처리할 때 이미 큐에 들어가, 3을 처리하며 넣은 5보다 앞에 있습니다. 큐는 넣은 순서대로 꺼내므로 4가 5보다 먼저 나옵니다.',
            },
            {
              text: '`[1, 3, 2, 5, 4]`',
              why: '이웃을 거꾸로 넣었을 때의 순서입니다. 이 코드는 `graph[v]`에 적힌 순서대로 넣으므로 1의 이웃 중 2가 먼저 큐에 들어갑니다.',
            },
            {
              text: '`[1, 2, 3, 4, 4, 5]`',
              why: '방문 확인 없이 넣었을 때의 결과입니다. 이 코드는 넣을 때 `visited[nxt] = true`로 표시하므로, 3을 처리할 때 4는 이미 방문 표시가 되어 다시 들어가지 않습니다.',
            },
          ],
        },
        kotlin: {
          code: {
            language: 'kotlin',
            source: `val graph = mapOf(1 to listOf(2, 3), 2 to listOf(4), 3 to listOf(4, 5), 4 to emptyList(), 5 to emptyList())
val visited = mutableSetOf(1)
val q = ArrayDeque(listOf(1))
val order = mutableListOf<Int>()
while (q.isNotEmpty()) {
    val v = q.removeFirst()
    order.add(v)
    for (nxt in graph.getValue(v)) {
        if (nxt !in visited) {
            visited.add(nxt)
            q.addLast(nxt)
        }
    }
}
println(order)`,
          },
          output: '[1, 2, 3, 4, 5]',
          distractors: [
            {
              text: '`[1, 2, 4, 3, 5]`',
              why: '재귀 DFS의 방문 순서입니다. 2를 꺼낸 뒤 4를 넣지만 큐에는 3이 먼저 들어 있으므로, 3이 4보다 먼저 나옵니다.',
            },
            {
              text: '`[1, 3, 5, 4, 2]`',
              why: '스택으로 구현한 반복 DFS의 방문 순서입니다. `addLast`로 뒤에 넣고 `removeFirst()`로 앞에서 꺼내므로 먼저 넣은 2가 3보다 먼저 나옵니다.',
            },
            {
              text: '`[1, 2, 3, 5, 4]`',
              why: '4는 2를 처리할 때 이미 큐에 들어가, 3을 처리하며 넣은 5보다 앞에 있습니다. 큐는 넣은 순서대로 꺼내므로 4가 5보다 먼저 나옵니다.',
            },
            {
              text: '`[1, 3, 2, 5, 4]`',
              why: '이웃을 거꾸로 넣었을 때의 순서입니다. 이 코드는 `graph`에 적힌 이웃 순서대로 넣으므로 1의 이웃 중 2가 먼저 큐에 들어갑니다.',
            },
            {
              text: '`[1, 2, 3, 4, 4, 5]`',
              why: '방문 확인 없이 넣었을 때의 결과입니다. 이 코드는 넣을 때 `visited`에 추가하므로, 3을 처리할 때 4는 이미 방문 표시가 되어 다시 들어가지 않습니다.',
            },
          ],
        },
        javascript: {
          code: {
            language: 'javascript',
            source: `const graph = { 1: [2, 3], 2: [4], 3: [4, 5], 4: [], 5: [] };
const visited = new Set([1]);
const q = [1];
const order = [];
while (q.length > 0) {
  const v = q.shift();
  order.push(v);
  for (const nxt of graph[v]) {
    if (!visited.has(nxt)) {
      visited.add(nxt);
      q.push(nxt);
    }
  }
}
console.log(JSON.stringify(order));`,
          },
          output: '[1,2,3,4,5]',
          correct: '`[1,2,3,4,5]`',
          distractors: [
            {
              text: '`[1,2,4,3,5]`',
              why: '재귀 DFS의 방문 순서입니다. 2를 꺼낸 뒤 4를 넣지만 큐에는 3이 먼저 들어 있으므로, 3이 4보다 먼저 나옵니다.',
            },
            {
              text: '`[1,3,5,4,2]`',
              why: '스택으로 구현한 반복 DFS의 방문 순서입니다. `push`는 배열 뒤에 넣고 `shift()`는 앞에서 꺼내므로 먼저 넣은 2가 3보다 먼저 나옵니다.',
            },
            {
              text: '`[1,2,3,5,4]`',
              why: '4는 2를 처리할 때 이미 큐에 들어가, 3을 처리하며 넣은 5보다 앞에 있습니다. 큐는 넣은 순서대로 꺼내므로 4가 5보다 먼저 나옵니다.',
            },
            {
              text: '`[1,3,2,5,4]`',
              why: '이웃을 거꾸로 넣었을 때의 순서입니다. 이 코드는 `graph[v]`에 적힌 순서대로 넣으므로 1의 이웃 중 2가 먼저 큐에 들어갑니다.',
            },
            {
              text: '`[1,2,3,4,4,5]`',
              why: '방문 확인 없이 넣었을 때의 결과입니다. 이 코드는 넣을 때 `visited`에 추가하므로, 3을 처리할 때 4는 이미 방문 표시가 되어 다시 들어가지 않습니다.',
            },
          ],
        },
      },
      tags: [
        '코드 읽기',
        'BFS',
        'output',
      ],
    },
  ],
};

export default content;

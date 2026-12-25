// 공개 저장소용 샘플 콘텐츠 — `npm run content:sample` 로 생성. 전체 콘텐츠는 비공개 저장소에 있습니다.
import type { AlgoTopicContent } from '@/content/types';

const content: AlgoTopicContent = {
  primer: `### 핵심 개념
그리디(탐욕법)는 **매 순간 가장 좋아 보이는 선택**을 하고, 그 선택을 되돌리지 않는 방법입니다.

- 한 번 고른 선택은 다시 검토하지 않습니다.
- 대부분 **정렬 + 한 번의 순회**로 끝나서 빠릅니다.
- 하지만 **항상 최적해를 보장하지는 않습니다.**

그리디가 최적해를 보장하려면 두 성질이 모두 필요합니다.

- **탐욕 선택 속성**: 지금 가장 좋아 보이는 선택을 포함하는 최적해가 존재합니다.
- **최적 부분 구조**: 그 선택을 하고 남은 문제의 최적해를 합치면 전체 최적해가 됩니다.`,
  questions: [
    {
      id: 'algo-greedy-q01',
      categoryId: 'greedy',
      type: 'mcq',
      difficulty: 1,
      prompt: '그리디(탐욕법) 알고리즘에 대한 설명으로 옳은 것은?',
      correct: '매 단계 가장 좋아 보이는 선택을 하고 되돌리지 않는다',
      distractors: [
        {
          text: '가능한 모든 경우를 하나씩 확인하므로 최적해를 보장한다',
          why: '모든 경우를 확인하는 것은 **완전 탐색**입니다. 그리디는 한 갈래의 선택만 따라가므로 최적해를 항상 보장하지는 않습니다.',
        },
        {
          text: '선택이 막히면 직전 단계로 돌아가 다른 선택을 시도한다',
          why: '막히면 되돌아가 다른 선택을 시도하는 것은 **백트래킹**입니다. 그리디는 한 번 한 선택을 되돌리지 않습니다.',
        },
        {
          text: '같은 부분 문제의 답을 표에 저장해 두고 필요할 때 재사용한다',
          why: '부분 문제의 답을 저장해 재사용하는 것은 **동적 계획법(DP)**입니다.',
        },
        {
          text: '문제를 절반씩 나눠 각각 재귀로 푼 뒤 두 결과를 합친다',
          why: '문제를 나눠 풀고 합치는 것은 병합 정렬 같은 **분할 정복**입니다.',
        },
        {
          text: '정렬 기준만 잘 정하면 어떤 문제든 항상 최적해를 얻는다',
          why: '그리디는 정렬과 자주 함께 쓰이지만 **탐욕 선택 속성**과 **최적 부분 구조**가 성립할 때만 최적입니다. 동전 1 · 4 · 6원으로 8원을 만들 때 큰 동전부터 고르면 3개지만 최적은 2개입니다.',
        },
        {
          text: '시작점에서 가까운 상태부터 차례로 넓혀 가며 탐색한다',
          why: '가까운 상태부터 차례로 넓혀 가는 것은 **너비 우선 탐색(BFS)**입니다.',
        },
      ],
      explanation: '그리디는 매 순간의 최선 선택을 확정하고 되돌아가지 않습니다. 그래서 빠르지만, **탐욕 선택 속성**과 **최적 부분 구조**가 성립할 때만 최적해를 보장합니다.',
      tags: [
        '개념',
      ],
    },
    {
      id: 'algo-greedy-q02',
      categoryId: 'greedy',
      type: 'mcq',
      difficulty: 1,
      prompt: '다음 코드의 출력과, 그 값이 8원을 만드는 **최소 동전 개수**인지를 바르게 짝지은 것은?',
      code: {
        language: 'python',
        source: `def greedy_coins(coins, amount):
    count = 0
    for c in sorted(coins, reverse=True):
        count += amount // c
        amount %= c
    return count

print(greedy_coins([1, 4, 6], 8))`,
      },
      output: '3',
      correct: '`3` — 최소 개수가 아니다',
      distractors: [
        {
          text: '`2` — 최소 개수다',
          why: '2개는 4원 2개로 만드는 실제 최소 개수지만, 이 코드는 큰 동전부터 고르므로 6원을 먼저 써서 3을 출력합니다.',
        },
        {
          text: '`3` — 최소 개수다',
          why: '출력은 3이 맞지만, 4원 2개를 쓰면 2개로 8원을 만들 수 있어 최소 개수가 아닙니다.',
        },
        {
          text: '`4` — 최소 개수가 아니다',
          why: '6원 1개를 쓰고 남은 2원을 1원 2개로 채우므로 모두 3개입니다.',
        },
        {
          text: '`8` — 최소 개수가 아니다',
          why: '작은 동전부터 고른다고 읽은 답입니다. `sorted(coins, reverse=True)`라 6원부터 고릅니다.',
        },
        {
          text: '`11` — 최소 개수가 아니다',
          why: '`amount %= c`로 남은 금액을 줄이는 것을 놓쳐 8 // 6 + 8 // 4 + 8 // 1을 더한 값입니다. 다음 동전은 남은 금액 2원으로 셉니다.',
        },
      ],
      explanation: `큰 동전부터 고르면 6원 1개를 쓰고, 남은 2원을 1원 2개로 채워 **3**이 출력됩니다. 하지만 4원 2개를 쓰면 **2개**로 8원을 만들 수 있으므로 최소 개수가 아닙니다.

동전 단위가 배수 관계가 아니면 큰 동전부터 고르는 그리디는 최적해를 보장하지 않습니다. 이럴 때는 \`dp[x] = min(dp[x - c] + 1)\` 형태의 DP로 풀어야 합니다.`,
      variants: {
        java: {
          code: {
            language: 'java',
            source: `import java.util.*;

public class Main {
    static int greedyCoins(Integer[] coins, int amount) {
        Arrays.sort(coins, Collections.reverseOrder());
        int count = 0;
        for (int c : coins) {
            count += amount / c;
            amount %= c;
        }
        return count;
    }

    public static void main(String[] args) {
        System.out.println(greedyCoins(new Integer[]{1, 4, 6}, 8));
    }
}`,
          },
          output: '3',
          distractors: [
            {
              text: '`2` — 최소 개수다',
              why: '2개는 4원 2개로 만드는 실제 최소 개수지만, 이 코드는 큰 동전부터 고르므로 6원을 먼저 써서 3을 출력합니다.',
            },
            {
              text: '`3` — 최소 개수다',
              why: '출력은 3이 맞지만, 4원 2개를 쓰면 2개로 8원을 만들 수 있어 최소 개수가 아닙니다.',
            },
            {
              text: '`4` — 최소 개수가 아니다',
              why: '6원 1개를 쓰고 남은 2원을 1원 2개로 채우므로 모두 3개입니다.',
            },
            {
              text: '`8` — 최소 개수가 아니다',
              why: '작은 동전부터 고른다고 읽은 답입니다. `Collections.reverseOrder()`로 내림차순 정렬하므로 6원부터 고릅니다.',
            },
            {
              text: '`11` — 최소 개수가 아니다',
              why: '`amount %= c`로 남은 금액을 줄이는 것을 놓쳐 8을 6, 4, 1로 나눈 몫(1 + 2 + 8)을 모두 더한 값입니다. 다음 동전은 남은 금액 2원으로 셉니다.',
            },
          ],
        },
        kotlin: {
          code: {
            language: 'kotlin',
            source: `fun greedyCoins(coins: List<Int>, amount: Int): Int {
    var remain = amount
    var count = 0
    for (c in coins.sortedDescending()) {
        count += remain / c
        remain %= c
    }
    return count
}

fun main() {
    println(greedyCoins(listOf(1, 4, 6), 8))
}`,
          },
          output: '3',
          distractors: [
            {
              text: '`2` — 최소 개수다',
              why: '2개는 4원 2개로 만드는 실제 최소 개수지만, 이 코드는 큰 동전부터 고르므로 6원을 먼저 써서 3을 출력합니다.',
            },
            {
              text: '`3` — 최소 개수다',
              why: '출력은 3이 맞지만, 4원 2개를 쓰면 2개로 8원을 만들 수 있어 최소 개수가 아닙니다.',
            },
            {
              text: '`4` — 최소 개수가 아니다',
              why: '6원 1개를 쓰고 남은 2원을 1원 2개로 채우므로 모두 3개입니다.',
            },
            {
              text: '`8` — 최소 개수가 아니다',
              why: '작은 동전부터 고른다고 읽은 답입니다. `sortedDescending()`은 내림차순이라 6원부터 고릅니다.',
            },
            {
              text: '`11` — 최소 개수가 아니다',
              why: '`remain %= c`로 남은 금액을 줄이는 것을 놓쳐 8을 6, 4, 1로 나눈 몫(1 + 2 + 8)을 모두 더한 값입니다. 다음 동전은 남은 금액 2원으로 셉니다.',
            },
          ],
        },
        javascript: {
          code: {
            language: 'javascript',
            source: `function greedyCoins(coins, amount) {
  let count = 0;
  for (const c of [...coins].sort((a, b) => b - a)) {
    count += Math.floor(amount / c);
    amount %= c;
  }
  return count;
}

console.log(greedyCoins([1, 4, 6], 8));`,
          },
          output: '3',
          distractors: [
            {
              text: '`2` — 최소 개수다',
              why: '2개는 4원 2개로 만드는 실제 최소 개수지만, 이 코드는 큰 동전부터 고르므로 6원을 먼저 써서 3을 출력합니다.',
            },
            {
              text: '`3` — 최소 개수다',
              why: '출력은 3이 맞지만, 4원 2개를 쓰면 2개로 8원을 만들 수 있어 최소 개수가 아닙니다.',
            },
            {
              text: '`4` — 최소 개수가 아니다',
              why: '6원 1개를 쓰고 남은 2원을 1원 2개로 채우므로 모두 3개입니다.',
            },
            {
              text: '`8` — 최소 개수가 아니다',
              why: '작은 동전부터 고른다고 읽은 답입니다. `sort((a, b) => b - a)`는 내림차순이라 6원부터 고릅니다.',
            },
            {
              text: '`11` — 최소 개수가 아니다',
              why: '`amount %= c`로 남은 금액을 줄이는 것을 놓쳐 8을 6, 4, 1로 나눈 몫(1 + 2 + 8)을 모두 더한 값입니다. 다음 동전은 남은 금액 2원으로 셉니다.',
            },
          ],
        },
      },
      tags: [
        '반례',
        '거스름돈',
        'output',
      ],
    },
  ],
};

export default content;

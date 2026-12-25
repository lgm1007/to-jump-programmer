// 공개 저장소용 샘플 콘텐츠 — `npm run content:sample` 로 생성. 전체 콘텐츠는 비공개 저장소에 있습니다.
import type { AlgoTopicContent } from '@/content/types';

const content: AlgoTopicContent = {
  primer: `### 핵심 개념
연속된 구간이나 정렬된 배열을 다룰 때, 이중 반복문 \`O(N²)\`을 \`O(N)\`으로 줄이는 기법들입니다.

- **투 포인터**: 두 인덱스를 한 방향으로만 움직입니다. 각 포인터가 최대 N번 움직이므로 \`O(N)\`입니다.
- **슬라이딩 윈도우**: 구간을 밀면서 새로 들어온 값은 더하고 빠져나간 값은 뺍니다.
- **누적 합**: \`P[i] = a[0] + … + a[i-1]\`을 미리 구해 두면 구간 합을 \`O(1)\`에 구합니다.`,
  questions: [
    {
      id: 'algo-two-pointer-q01',
      categoryId: 'two-pointer',
      type: 'mcq',
      difficulty: 1,
      prompt: '길이 N인 배열 `a`에 대해 "인덱스 `l`부터 `r`까지의 합"을 묻는 질의가 Q개 주어집니다(N, Q ≤ 100,000). 인덱스는 0부터 시작하고 구간은 양 끝을 포함합니다. 가장 알맞은 방법은?',
      correct: '누적 합 배열 `P`를 만들고 `P[r + 1] - P[l]`로 답한다',
      distractors: [
        {
          text: '질의마다 `l`부터 `r`까지 직접 더한다',
          why: '질의 하나에 최대 `O(N)`, 전체 `O(N × Q)` = 최대 100억 번이라 시간 초과입니다.',
        },
        {
          text: '질의마다 배열을 정렬한 뒤 더한다',
          why: '정렬하면 원소의 위치가 바뀌어 "인덱스 `l`부터 `r`까지"라는 구간의 의미가 사라집니다. 정렬 비용도 질의마다 `O(N log N)`입니다.',
        },
        {
          text: '질의마다 이분 탐색으로 `l`과 `r`의 위치를 찾는다',
          why: '`l`과 `r`은 이미 인덱스로 주어지므로 찾을 필요가 없고, 이분 탐색은 위치를 찾을 뿐 합을 빠르게 구해 주지 않습니다.',
        },
        {
          text: '두 포인터 `l`, `r`을 질의에 맞춰 옮기며 합을 더하고 뺀다',
          why: '질의 구간이 제멋대로 바뀌면 포인터를 매번 최대 N칸씩 옮겨야 해 최악 `O(N × Q)`입니다.',
        },
        {
          text: '`(l, r)`별 합을 해시맵에 저장해 두고 같은 질의가 오면 재사용한다',
          why: '같은 질의가 반복될 때만 도움이 됩니다. 질의가 모두 다르면 매번 직접 더하는 것과 같아 최악 `O(N × Q)`입니다.',
        },
        {
          text: '가능한 모든 `(l, r)` 쌍의 합을 2차원 표로 미리 계산해 둔다',
          why: '질의는 `O(1)`이지만 쌍이 약 N²/2 = 50억 개라 표를 만드는 시간과 메모리를 감당할 수 없습니다.',
        },
      ],
      explanation: `누적 합은 \`O(N)\` 전처리 후 질의마다 뺄셈 한 번(\`O(1)\`)이므로 전체 \`O(N + Q)\`입니다. N과 Q가 모두 100,000이어도 약 20만 번의 연산으로 끝납니다.

\`\`\`python
P = [0] * (n + 1)
for i in range(n):
    P[i + 1] = P[i] + a[i]
# a[l] + ... + a[r] = P[r + 1] - P[l]
\`\`\``,
    },
    {
      id: 'algo-two-pointer-q02',
      categoryId: 'two-pointer',
      type: 'mcq',
      difficulty: 1,
      prompt: '다음 코드의 출력 결과는?',
      code: {
        language: 'python',
        source: `def solve(nums, k):
    window = sum(nums[:k])
    best = window
    for i in range(k, len(nums)):
        window += nums[i] - nums[i - k]
        best = max(best, window)
    return best

print(solve([4, -1, 2, 7, -3, 5, 1], 3))`,
      },
      correct: '`9`',
      distractors: [
        {
          text: '`8`',
          why: '두 번째 구간(-1, 2, 7)의 합입니다. 그 뒤 구간 7, -3, 5의 합이 9로 더 큽니다.',
        },
        {
          text: '`15`',
          why: '길이 제한 없이 가장 큰 연속 합(배열 전체의 합)을 구했을 때의 값입니다. 이 코드는 길이가 정확히 3인 구간만 봅니다.',
        },
        {
          text: '`5`',
          why: '첫 구간(4, -1, 2)의 합입니다. 반복하면서 더 큰 구간 합이 나올 때마다 `best`가 갱신됩니다.',
        },
        {
          text: '`3`',
          why: '마지막 구간(-3, 5, 1)의 합입니다. 함수는 마지막 `window`가 아니라 지금까지의 최댓값 `best`를 반환합니다.',
        },
        {
          text: '`16`',
          why: '연속 조건을 무시하고 가장 큰 세 수(7, 5, 4)를 더한 값입니다. 슬라이딩 윈도우는 붙어 있는 3개만 봅니다.',
        },
      ],
      explanation: `길이 3인 구간을 한 칸씩 밀면서, 새로 들어온 값을 더하고 빠져나간 값을 빼는 **고정 크기 슬라이딩 윈도우**입니다.

| 구간 | 합 |
|---|---|
| 4, -1, 2 | 5 |
| -1, 2, 7 | 8 |
| 2, 7, -3 | 6 |
| 7, -3, 5 | 9 |
| -3, 5, 1 | 3 |

최댓값은 9입니다. 구간마다 K개를 처음부터 다시 더하면 \`O(N × K)\`지만, 이 방식은 \`O(N)\`입니다.`,
      output: '9',
      variants: {
        java: {
          code: {
            language: 'java',
            source: `public class Main {
    static int solve(int[] nums, int k) {
        int window = 0;
        for (int i = 0; i < k; i++) window += nums[i];
        int best = window;
        for (int i = k; i < nums.length; i++) {
            window += nums[i] - nums[i - k];
            best = Math.max(best, window);
        }
        return best;
    }

    public static void main(String[] args) {
        System.out.println(solve(new int[]{4, -1, 2, 7, -3, 5, 1}, 3));
    }
}`,
          },
          output: '9',
        },
        kotlin: {
          code: {
            language: 'kotlin',
            source: `fun solve(nums: IntArray, k: Int): Int {
    var window = nums.take(k).sum()
    var best = window
    for (i in k until nums.size) {
        window += nums[i] - nums[i - k]
        best = maxOf(best, window)
    }
    return best
}

fun main() {
    println(solve(intArrayOf(4, -1, 2, 7, -3, 5, 1), 3))
}`,
          },
          output: '9',
        },
        javascript: {
          code: {
            language: 'javascript',
            source: `function solve(nums, k) {
  let window = nums.slice(0, k).reduce((a, b) => a + b, 0);
  let best = window;
  for (let i = k; i < nums.length; i++) {
    window += nums[i] - nums[i - k];
    best = Math.max(best, window);
  }
  return best;
}

console.log(solve([4, -1, 2, 7, -3, 5, 1], 3));`,
          },
          output: '9',
        },
      },
      tags: [
        'output',
      ],
    },
  ],
};

export default content;

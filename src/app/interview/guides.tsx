import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Inline } from '@/components/rich-text';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { CASE_GUIDES, GUIDE_USES } from '@/content';
import { GUIDES_INTRO } from '@/content/case';
import { useColors } from '@/theme/theme-provider';
import { spacing } from '@/theme/tokens';

/** 실전 사례 개선 방향 모음 — 문제 유형별로 "이럴 땐 이렇게, 이유는 이것, 이것을 조심" 을 바로 찾는다 */
export default function CaseGuidesScreen() {
  const c = useColors();
  return (
    <Screen>
      <Stack.Screen options={{ title: '개선 방향 모음' }} />
      <View style={{ gap: spacing.sm }}>
        <Text variant="title2" heading={1}>
          실전 사례 개선 방향 모음
        </Text>
        <Inline text={GUIDES_INTRO} variant="callout" color={c.textSecondary} />
      </View>
      {CASE_GUIDES.map((g) => (
        <Card key={g.id} href={`/interview/guide/${g.id}`} style={{ gap: spacing.xs }}>
          <View style={styles.head}>
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {g.title}
            </Text>
            <Text variant="small" color="textTertiary">
              사례 {GUIDE_USES[g.id]?.length ?? 0}개
            </Text>
            <Ionicons name="chevron-forward" size={16} color={c.textTertiary} />
          </View>
          <Inline text={g.summary} variant="subhead" color={c.textSecondary} />
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});

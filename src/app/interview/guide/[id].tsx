import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ConsiderationList, FitBadge } from '@/components/case-improvement';
import { Inline, RichText } from '@/components/rich-text';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/misc';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { CASE_GUIDE_MAP, CS_CATEGORY_MAP, GUIDE_USES } from '@/content';
import { AdSlot } from '@/features/ads';
import { useColors } from '@/theme/theme-provider';
import { spacing } from '@/theme/tokens';

/** 실전 사례 공통 개선 방향 — 어떤 병목에 왜 듣는지, 언제 쓰면 안 되는지, 쓸 때 조심할 것, 이 방향을 다룬 사례 */
export default function CaseGuideScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const guide = CASE_GUIDE_MAP[id];
  if (!guide) {
    return (
      <Screen>
        <EmptyState title="개선 방향을 찾을 수 없어요" />
      </Screen>
    );
  }
  const uses = GUIDE_USES[guide.id] ?? [];
  return (
    <Screen>
      <Stack.Screen options={{ title: '개선 방향' }} />
      <View style={{ gap: spacing.sm }}>
        <Text variant="small" tint={c.cs} weight="600">
          실전 사례 · 개선 방향
        </Text>
        <Text variant="title2" heading={1}>
          {guide.title}
        </Text>
        <Inline text={guide.summary} variant="callout" color={c.textSecondary} />
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="headline" heading={2}>
          왜 효과가 있나요?
        </Text>
        <RichText text={guide.principle} variant="callout" />
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="headline" heading={2}>
          효과가 없거나 오히려 나빠지는 경우
        </Text>
        {guide.notFor.map((item, i) => (
          <View key={i} style={styles.bullet}>
            <Ionicons name="close-circle-outline" size={17} color={c.danger} style={{ marginTop: 3 }} />
            <View style={{ flex: 1 }}>
              <Inline text={item} variant="callout" />
            </View>
          </View>
        ))}
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="headline" heading={2}>
          고려 사항
        </Text>
        <Card style={[styles.consider, { borderLeftColor: c.cs }]}>
          <ConsiderationList considerations={guide.considerations} />
        </Card>
      </View>

      <AdSlot />

      {uses.length > 0 && (
        <View style={{ gap: spacing.sm }}>
          <Text variant="headline" heading={2}>
            이 개선 방향을 다룬 사례 {uses.length}개
          </Text>
          {uses.map(({ lesson, fixes }) => (
            <Card key={lesson.id} href={`/interview/lesson/${lesson.id}`} style={{ gap: spacing.sm }}>
              <View style={styles.useHead}>
                <Text variant="small" color="textTertiary" style={{ flex: 1 }} numberOfLines={1}>
                  {CS_CATEGORY_MAP[lesson.categoryId]?.title}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={c.textTertiary} />
              </View>
              <Text variant="bodyStrong">{lesson.title}</Text>
              {fixes.map((fix, i) => (
                <View key={i} style={styles.useFix}>
                  <FitBadge fit={fix.fit} />
                  <View style={{ flex: 1 }}>
                    <Inline text={`${fix.direction} — **병목**: ${fix.bottleneck}`} variant="subhead" color={c.textSecondary} />
                  </View>
                </View>
              ))}
            </Card>
          ))}
        </View>
      )}

      <Card href="/interview/guides" style={styles.more}>
        <Ionicons name="compass-outline" size={18} color={c.cs} />
        <Text variant="subhead" weight="600" style={{ flex: 1 }}>
          다른 개선 방향 보기
        </Text>
        <Ionicons name="chevron-forward" size={16} color={c.textTertiary} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bullet: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  consider: { borderLeftWidth: 3 },
  useHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  useFix: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  more: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});

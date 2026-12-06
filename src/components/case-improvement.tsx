import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { Inline } from '@/components/rich-text';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import type { IconName } from '@/components/ui/misc';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Text } from '@/components/ui/text';
import { CASE_GUIDE_MAP, type CaseFix, type CaseFixFit, type CaseImprovement, type Considerations } from '@/content';
import { CASE_FIT_LABEL, CONSIDERATION_GROUPS, considerationTargets } from '@/content/case';
import type { TypographyVariant } from '@/theme/tokens';
import { useColors } from '@/theme/theme-provider';
import { spacing } from '@/theme/tokens';

const FIT_TONE: Record<CaseFixFit, BadgeTone> = { applied: 'success', partial: 'warning', ineffective: 'neutral' };
const FIT_ICON: Record<CaseFixFit, IconName> = { applied: 'checkmark', partial: 'remove', ineffective: 'close' };

export function FitBadge({ fit }: { fit: CaseFixFit }) {
  return <Badge label={CASE_FIT_LABEL[fit]} tone={FIT_TONE[fit]} icon={FIT_ICON[fit]} />;
}

/** 이름표 + 인라인 문장 한 줄 (병목 · 원리) */
function LabeledLine({ label, text, variant }: { label: string; text: string; variant: TypographyVariant }) {
  const c = useColors();
  return (
    <View style={{ gap: 2 }}>
      <Text variant="captionStrong" tint={c.cs}>
        {label}
      </Text>
      <Inline text={text} variant={variant} />
    </View>
  );
}

/** 고려 사항 — 쓰지 말아야 할 때 · 새로 생기는 문제 · 실패 모드와 대응 · 이상을 알아차리는 지표 */
export function ConsiderationList({ considerations, variant = 'callout' }: { considerations: Considerations; variant?: TypographyVariant }) {
  const c = useColors();
  return (
    <View style={{ gap: spacing.md }}>
      {CONSIDERATION_GROUPS.map(({ key, label }) => (
        <View key={key} style={{ gap: 6 }}>
          <Text variant="captionStrong" color="textSecondary">
            {label}
          </Text>
          {considerations[key].map((item, i) => (
            <View key={i} style={styles.bullet}>
              <Text variant={variant} style={{ color: c.textTertiary, width: 14 }}>
                •
              </Text>
              <View style={{ flex: 1 }}>
                <Inline text={item} variant={variant} />
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** 병목 → 개선 방향 → 원리 카드 하나. 공통 가이드가 있으면 카드를 누르면 가이드로 간다 */
export function FixCard({ fix, variant = 'callout', showGuideLink = true }: { fix: CaseFix; variant?: TypographyVariant; showGuideLink?: boolean }) {
  const c = useColors();
  const guide = fix.guide ? CASE_GUIDE_MAP[fix.guide] : undefined;
  const linked = showGuideLink && guide;
  return (
    <Card style={styles.fix} href={linked ? `/interview/guide/${guide.id}` : undefined}>
      <View style={styles.fixHead}>
        <FitBadge fit={fix.fit} />
        <View style={{ flex: 1 }}>
          <Inline text={fix.direction} variant="bodyStrong" />
        </View>
      </View>
      <LabeledLine label="병목" text={fix.bottleneck} variant={variant} />
      <LabeledLine label={fix.fit === 'ineffective' ? '효과가 없는 이유' : '원리'} text={fix.principle} variant={variant} />
      {linked && (
        <View style={styles.guideLink}>
          <Ionicons name="compass-outline" size={15} color={c.cs} />
          <Text variant="small" tint={c.cs} style={{ flex: 1 }}>
            공통 가이드: {guide.title}
          </Text>
          <Ionicons name="chevron-forward" size={15} color={c.cs} />
        </View>
      )}
    </Card>
  );
}

/**
 * 실전 사례 레슨의 개선 방향 정리 — '개선 방향과 원리'(병목 → 방향 → 원리)와 방향별 '고려 사항'.
 * 레슨 본문의 '면접에서 말하는 법' 앞에 들어간다.
 */
export function CaseImprovementView({ improvement, variant = 'callout' }: { improvement: CaseImprovement; variant?: TypographyVariant }) {
  const c = useColors();
  const targets = considerationTargets(improvement.fixes, CASE_GUIDE_MAP);
  return (
    <View style={{ gap: spacing.md }}>
      <Text variant="headline" heading={2}>
        개선 방향과 원리
      </Text>
      <Inline text={`**문제 상황** — ${improvement.problem}`} variant={variant} />
      {improvement.fixes.map((fix, i) => (
        <FixCard key={i} fix={fix} variant={variant} />
      ))}

      {targets.length > 0 && (
        <>
          <Text variant="headline" heading={2} style={{ marginTop: spacing.xs }}>
            고려 사항
          </Text>
          {targets.map(({ title, fromGuide, guide, considerations }, i) => (
            <Card key={i} style={[styles.consider, { borderLeftColor: c.cs }]}>
              <View style={{ gap: 2 }}>
                <Inline text={title} variant="bodyStrong" />
                {fromGuide && (
                  <Text variant="small" color="textTertiary">
                    여러 사례에 공통인 고려 사항이에요
                  </Text>
                )}
              </View>
              <ConsiderationList considerations={considerations} variant={variant} />
              {guide && (
                <PressableScale href={`/interview/guide/${guide.id}`} style={styles.guideLink} accessibilityRole="link">
                  <Ionicons name="compass-outline" size={15} color={c.cs} />
                  <Text variant="small" tint={c.cs} style={{ flex: 1 }}>
                    {`공통 가이드 '${guide.title}' 전체 보기 — 원리 · 효과 없는 경우 · 다룬 사례`}
                  </Text>
                  <Ionicons name="chevron-forward" size={15} color={c.cs} />
                </PressableScale>
              )}
            </Card>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fix: { gap: spacing.sm },
  fixHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  guideLink: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  consider: { gap: spacing.md, borderLeftWidth: 3 },
  bullet: { flexDirection: 'row', alignItems: 'flex-start' },
});

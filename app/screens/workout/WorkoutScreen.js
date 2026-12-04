import { useCallback, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLanguage } from '../../context/LanguageContext';
import { stripEmoji } from '../../lib/text';

/*
 * Full workout plan for today. Opened from the compact
 * "Today's session" card on Home, which passes the workout
 * object returned by the recommendation API as a route param.
 */

function ExerciseVideo({ videoUrl }) {
  const player = useVideoPlayer(videoUrl, playerInstance => {
    playerInstance.loop = true;
    playerInstance.muted = true;
    playerInstance.play();
  });

  useFocusEffect(
    useCallback(() => {
      if (!videoUrl) return undefined;

      player.currentTime = 0;
      player.play();

      return () => {
        player.pause();
      };
    }, [player, videoUrl])
  );

  if (!videoUrl) return null;

  return (
    <View style={styles.exerciseVideoContainer}>
      <VideoView
        player={player}
        style={styles.exerciseVideo}
        contentFit="contain"
        nativeControls={false}
        allowsFullscreen
      />
    </View>
  );
}

export default function WorkoutScreen({ navigation, route }) {
  const { t, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const workout = route?.params?.workout || null;
  const [reasonExpanded, setReasonExpanded] = useState(false);

  const exercises = Array.isArray(workout?.main_workout)
    ? workout.main_workout
    : [];
  const exerciseMedia = Array.isArray(workout?.exercise_media)
    ? workout.exercise_media
    : [];
  const warmupMedia = Array.isArray(workout?.warmup_media)
    ? workout.warmup_media
    : [];
  const cooldownMedia = Array.isArray(workout?.cooldown_media)
    ? workout.cooldown_media
    : [];

  /* Phases are numbered dynamically so the numbering stays 1, 2, 3. */
  const phases = [
    workout?.warmup
      ? { key: 'warmup', title: t('home.warmup'), text: workout.warmup, media: warmupMedia }
      : null,
    exercises.length > 0
      ? { key: 'main', title: t('home.mainWorkout'), isExerciseList: true }
      : null,
    workout?.cooldown
      ? { key: 'cooldown', title: t('home.cooldown'), text: workout.cooldown, media: cooldownMedia }
      : null,
  ].filter(Boolean);

  const chips = [workout?.duration, workout?.intensity, workout?.frequency]
    .map(stripEmoji)
    .filter(Boolean);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.backText}>
            {isRTL ? '→' : '←'}
          </Text>
        </TouchableOpacity>

        <Text style={styles.topTitle} numberOfLines={1}>
          {t('home.todaySession')}
        </Text>

        <View style={styles.backButtonSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
      >
        {!workout ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>{t('home.noWorkout')}</Text>
            <Text style={styles.emptyText}>{t('home.noWorkoutDesc')}</Text>
          </View>
        ) : (
          <View style={styles.sectionCard}>
            <View style={styles.sectionCardHeader}>
              <View style={styles.sectionHeaderTextWrap}>
                <Text style={styles.sectionCardTitle}>
                  {stripEmoji(workout.title) || t('home.mainWorkout')}
                </Text>
                <Text style={styles.sectionCardSubtitle}>
                  {t('home.personalizedToday')}
                </Text>
              </View>
            </View>

            <View style={styles.sectionSummary}>
              <View style={styles.sectionSummaryBody}>
                <Text style={styles.sectionSummaryTitle}>
                  {exercises.length > 0
                    ? `${exercises.length} ${t('home.exercises')}`
                    : t('home.mainWorkout')}
                </Text>

                {workout.description ? (
                  <Text style={styles.sectionSummaryText}>
                    {stripEmoji(workout.description)}
                  </Text>
                ) : null}

                {chips.length > 0 ? (
                  <View style={styles.summaryChipRow}>
                    {chips.map((chip, index) => (
                      <View key={`chip-${index}`} style={styles.summaryChip}>
                        <Text style={styles.summaryChipText} numberOfLines={1}>
                          {chip}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            </View>

            {phases.map((phase, index) => (
              <View key={phase.key} style={styles.unifiedPhaseCard}>
                <View style={styles.unifiedPhaseHeader}>
                  <View style={styles.unifiedPhaseNumber}>
                    <Text style={styles.unifiedPhaseNumberText}>{index + 1}</Text>
                  </View>

                  <View style={styles.unifiedPhaseHeading}>
                    <Text style={styles.unifiedPhaseLabel}>
                      {t('home.phase')} {index + 1}
                    </Text>
                    <Text style={styles.unifiedPhaseTitle}>{phase.title}</Text>
                  </View>

                  {phase.isExerciseList ? (
                    <View style={styles.itemPill}>
                      <Text style={styles.itemPillText}>
                        {exercises.length} {t('home.exercises')}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {phase.isExerciseList ? (
                  <View style={styles.exerciseList}>
                    {exercises.map((item, exerciseIndex) => {
                      const media = exerciseMedia[exerciseIndex];

                      return (
                        <View
                          key={media?.exercise_key || `${item}-${exerciseIndex}`}
                          style={styles.exerciseMediaCard}
                        >
                          <View style={styles.exerciseLine}>
                            <View style={styles.exerciseLineNumber}>
                              <Text style={styles.exerciseLineNumberText}>
                                {exerciseIndex + 1}
                              </Text>
                            </View>
                            <View style={styles.exerciseMediaText}>
                              <Text style={styles.exerciseLineText}>
                                {stripEmoji(item)}
                              </Text>
                            </View>
                          </View>

                          {media?.video_url ? (
                            <ExerciseVideo videoUrl={media.video_url} />
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                ) : null}

                {!phase.isExerciseList &&
                  phase.media?.map((media, mediaIndex) => (
                    <View
                      key={media.exercise_key || `${phase.key}-${mediaIndex}`}
                      style={styles.phaseMediaContent}
                    >
                      <View style={styles.phaseExerciseInfo}>
                        <Text style={styles.phaseExerciseName}>
                          {stripEmoji(media.exercise_name)}
                        </Text>
                        {media.dose ? (
                          <Text style={styles.phaseExerciseDose}>
                            {stripEmoji(media.dose)}
                          </Text>
                        ) : null}
                      </View>

                      {media.video_url ? (
                        <ExerciseVideo videoUrl={media.video_url} />
                      ) : null}
                    </View>
                  ))}

                {!phase.isExerciseList && phase.text && !phase.media?.length ? (
                  <Text style={styles.phaseFallbackText}>
                    {stripEmoji(phase.text)}
                  </Text>
                ) : null}
              </View>
            ))}

            {workout.reason ? (
              <TouchableOpacity
                style={styles.reasonBox}
                activeOpacity={0.8}
                onPress={() => setReasonExpanded(current => !current)}
              >
                <Text style={styles.reasonTitle}>{t('home.whyWorkout')}</Text>
                <Text
                  style={styles.reasonText}
                  numberOfLines={reasonExpanded ? undefined : 4}
                >
                  {stripEmoji(workout.reason)}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F6F8F7',
  },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },

  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  backButtonSpacer: {
    width: 40,
    height: 40,
  },

  backText: {
    fontSize: 20,
    color: '#1C1C1E',
  },

  topTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    color: '#1C1C1E',
  },

  emptyCard: {
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1C1C1E',
    textAlign: 'center',
  },

  emptyText: {
    fontSize: 13,
    color: '#858585',
    marginTop: 6,
    textAlign: 'center',
  },

  sectionCard: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E7EEEA',
    shadowColor: '#173D30',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },

  sectionCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },

  sectionHeaderTextWrap: {
    flex: 1,
    minWidth: 0,
  },

  sectionCardTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    color: '#1C1C1E',
  },

  sectionCardSubtitle: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 17,
    color: '#858585',
  },

  sectionSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 17,
    backgroundColor: '#E5F8F2',
  },

  sectionSummaryBody: {
    flex: 1,
    minWidth: 0,
  },

  sectionSummaryTitle: {
    color: '#087E60',
    fontSize: 12,
    fontWeight: '900',
  },

  sectionSummaryText: {
    color: '#41675C',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },

  summaryChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },

  summaryChip: {
    maxWidth: '100%',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
  },

  summaryChipText: {
    fontSize: 10,
    color: '#087E60',
    fontWeight: '700',
  },

  unifiedPhaseCard: {
    width: '100%',
    marginTop: 14,
    padding: 16,
    borderRadius: 22,
    backgroundColor: '#FAFCFB',
    borderWidth: 1,
    borderColor: '#E4ECE8',
    overflow: 'hidden',
  },

  unifiedPhaseHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },

  unifiedPhaseNumber: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#00A982',
    alignItems: 'center',
    justifyContent: 'center',
  },

  unifiedPhaseNumberText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
  },

  unifiedPhaseHeading: {
    flex: 1,
    marginHorizontal: 12,
  },

  unifiedPhaseLabel: {
    color: '#00A982',
    fontSize: 11,
    fontWeight: '800',
  },

  unifiedPhaseTitle: {
    marginTop: 2,
    color: '#1C1C1E',
    fontSize: 18,
    fontWeight: '900',
  },

  itemPill: {
    flexShrink: 0,
    maxWidth: '34%',
    backgroundColor: '#E5F8F2',
    borderRadius: 18,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginStart: 8,
  },

  itemPillText: {
    color: '#087E60',
    fontSize: 9,
    fontWeight: '800',
  },

  exerciseList: {
    marginTop: 10,
  },

  exerciseMediaCard: {
    width: '100%',
    marginTop: 12,
    padding: 12,
    borderRadius: 18,
    backgroundColor: '#FAFCFB',
    borderWidth: 1,
    borderColor: '#E4ECE8',
  },

  exerciseLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: '#EAEEEC',
  },

  exerciseLineNumber: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#00A77B',
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 10,
    marginTop: 1,
  },

  exerciseLineNumberText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },

  exerciseMediaText: {
    flex: 1,
  },

  exerciseLineText: {
    flex: 1,
    color: '#4B4B4B',
    fontSize: 12,
    lineHeight: 19,
  },

  exerciseVideoContainer: {
    width: '100%',
    height: 250,
    marginTop: 12,
    overflow: 'hidden',
    borderRadius: 18,
    backgroundColor: '#F5F1E8',
  },

  exerciseVideo: {
    width: '100%',
    height: '100%',
  },

  phaseMediaContent: {
    width: '100%',
  },

  phaseExerciseInfo: {
    width: '100%',
    marginBottom: 2,
  },

  phaseExerciseName: {
    color: '#1C1C1E',
    fontSize: 14,
    fontWeight: '800',
  },

  phaseExerciseDose: {
    marginTop: 4,
    color: '#6D7471',
    fontSize: 12,
  },

  phaseFallbackText: {
    color: '#737876',
    fontSize: 13,
    lineHeight: 20,
  },

  reasonBox: {
    marginTop: 12,
    borderRadius: 16,
    padding: 12,
    backgroundColor: '#E5F8F2',
  },

  reasonTitle: {
    fontSize: 11,
    color: '#087E60',
    fontWeight: '800',
  },

  reasonText: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 17,
    color: '#41675C',
  },
});

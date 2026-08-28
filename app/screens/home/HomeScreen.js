import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../context/LanguageContext';


const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || ''
).replace(/\/+$/, '');


const FALLBACK_MEALS = [
  {
    title: 'Grilled Chicken Salad',
    recommendation: 'High-protein meal idea.',
    reason: 'Good for balanced nutrition.',
  },
  {
    title: 'Oats with Berries',
    recommendation: 'Energy-boosting breakfast.',
    reason: 'Good source of carbs and fiber.',
  },
  {
    title: 'Lentil Soup',
    recommendation: 'Fiber-rich meal.',
    reason: 'Supports digestion.',
  },
];


const LABELS = {
  muscle_gain: 'Muscle gain',
  weight_loss: 'Weight loss',
  weight_management: 'Weight management',
  general_wellness: 'General wellness',
  glycemic_balance: 'Blood-sugar balance',
  insulin_sensitivity: 'Insulin sensitivity',
  digestion: 'Digestive wellness',
  constipation: 'Digestive regularity',
  detox: 'Detox support',
  respiratory_support: 'Respiratory wellness',
  stress_anxiety: 'Stress balance',
  sleep: 'Sleep quality',
};


const WEEK_DAYS = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
];


function formatLabel(value) {
  if (!value) {
    return '—';
  }

  return (
    LABELS[value] ||
    String(value).replace(/_/g, ' ')
  );
}


function normalizeGoals(goals) {
  if (Array.isArray(goals)) {
    return goals.filter(Boolean);
  }

  if (goals) {
    return [goals];
  }

  return [];
}


function compactNumber(value) {
  if (
    value === null ||
    value === undefined ||
    Number.isNaN(Number(value))
  ) {
    return '—';
  }

  return Math.round(Number(value)).toLocaleString();
}


function clampPercent(value) {
  return Math.max(
    0,
    Math.min(Number(value) || 0, 100)
  );
}


function getDayLabel(dateValue) {
  if (!dateValue) {
    return '';
  }

  const parsedDate = new Date(dateValue);

  if (Number.isNaN(parsedDate.getTime())) {
    return '';
  }

  return WEEK_DAYS[parsedDate.getDay()];
}


function AiBadge({
  text = 'Personalized by Shifa',
}) {
  return (
    <View style={styles.aiBadge}>
      <Text style={styles.aiBadgeText}>
        ✨ {text}
      </Text>
    </View>
  );
}


function MetricCard({
  emoji,
  value,
  label,
  accent = false,
}) {
  return (
    <View
      style={[
        styles.metricCard,
        accent && styles.metricCardAccent,
      ]}
    >
      <Text style={styles.metricEmoji}>
        {emoji}
      </Text>

      <Text
        style={styles.metricValue}
        numberOfLines={1}
      >
        {value}
      </Text>

      <Text style={styles.metricLabel}>
        {label}
      </Text>
    </View>
  );
}


function MiniBarChart({
  data,
  valueKey,
  unit = '',
}) {
  const points = (data || [])
    .filter(
      item =>
        item &&
        item[valueKey] !== null &&
        item[valueKey] !== undefined
    )
    .slice(-7);

  if (points.length === 0) {
    return (
      <View style={styles.emptyChart}>
        <Text style={styles.emptyChartEmoji}>
          📊
        </Text>

        <Text style={styles.emptyChartText}>
          Not enough data yet.
        </Text>
      </View>
    );
  }

  const maximum = Math.max(
    ...points.map(
      item => Number(item[valueKey]) || 0
    ),
    1
  );

  return (
    <View style={styles.chartContainer}>
      {points.map((item, index) => {
        const value =
          Number(item[valueKey]) || 0;

        const height = Math.max(
          (value / maximum) * 65,
          5
        );

        return (
          <View
            key={`${item.date}-${index}`}
            style={styles.chartColumn}
          >
            <Text
              style={styles.chartValue}
              numberOfLines={1}
            >
              {Math.round(value)}
              {unit}
            </Text>

            <View
              style={[
                styles.chartBar,
                {
                  height,
                },
              ]}
            />

            <Text style={styles.chartDay}>
              {getDayLabel(item.date)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}


export default function HomeScreen({
  navigation,
}) {
  const { t, isRTL } = useLanguage();

  const [profile, setProfile] =
    useState(null);

  const [loyalty, setLoyalty] =
    useState(null);

  const [products, setProducts] =
    useState([]);

  const [meals, setMeals] =
    useState([]);

  const [exercises, setExercises] =
    useState([]);

  const [dailyActions, setDailyActions] =
    useState([]);

  const [warnings, setWarnings] =
    useState([]);

  const [
    priorityFocus,
    setPriorityFocus,
  ] = useState('');

  const [
    profileSummary,
    setProfileSummary,
  ] = useState(null);

  const [
    checkinResult,
    setCheckinResult,
  ] = useState(null);

  const [dashboard, setDashboard] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [
    checkInVisible,
    setCheckInVisible,
  ] = useState(false);

  const [
    safetyVisible,
    setSafetyVisible,
  ] = useState(false);

  const [
    selectedProduct,
    setSelectedProduct,
  ] = useState(null);

  const [
    workoutExpanded,
    setWorkoutExpanded,
  ] = useState(false);
  const [
    mealsExpanded,
    setMealsExpanded,
  ] = useState(true);

  const [
    loyaltyMessageVisible,
    setLoyaltyMessageVisible,
  ] = useState(true);
  const [
    dashboardExpanded,
    setDashboardExpanded,
  ] = useState(false);

  const [checkIn, setCheckIn] =
    useState({
      ate: '',
      feeling: '',
      exercise: '',
    });

  const [aiTip, setAiTip] =
    useState('');

  const [greeting, setGreeting] =
    useState('');


  useEffect(() => {
    setGreetingByTime();
    fetchData();
  }, []);


  const setGreetingByTime = () => {
    const hour = new Date().getHours();

    if (hour < 12) {
      setGreeting(t('home.goodMorning'));
    } else if (hour < 17) {
      setGreeting(t('home.goodAfternoon'));
    } else {
      setGreeting(t('home.goodEvening'));
    }
  };


  const fetchData = async () => {
    try {
      setLoading(true);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        return;
      }

      const [
        { data: profileData },
        { data: loyaltyData },
      ] = await Promise.all([
        supabase
          .from('user_profiles')
          .select('*')
          .eq('id', user.id)
          .single(),

        supabase
          .from('loyalty')
          .select('*')
          .eq('id', user.id)
          .single(),
      ]);

      setProfile(profileData);
      setLoyalty(loyaltyData);
      

      // =========================
      // RECOMMENDATION AGENT
      // =========================

      try {
        const recommendationResponse =
          await fetch(
            `${API_URL}/recommend`,
            {
              method: 'POST',

              headers: {
                'Content-Type':
                  'application/json',
              },

              body: JSON.stringify({
                user_id: user.id,

                age:
                  Number(
                    profileData?.age
                  ) || 0,

                weight:
                  Number(
                    profileData?.weight
                  ) || 0,

                height:
                  Number(
                    profileData?.height
                  ) || 0,

                sex:
                  profileData?.sex || '',

                goals: normalizeGoals(
                  profileData?.goals
                ),

                medical_conditions:
                  profileData
                    ?.medical_conditions ||
                  [],

                language:
                  profileData?.language ||
                  'ar',

                activity_info:
                  profileData
                    ?.activity_level ||
                  '',
              }),
            }
          );

        const rawRecommendation =
          await recommendationResponse.text();

        if (!recommendationResponse.ok) {
          throw new Error(
            `Recommend API failed (${recommendationResponse.status}): ${rawRecommendation}`
          );
        }

        const recommendationData =
          JSON.parse(rawRecommendation);

        const mappedProducts = (
          recommendationData
            .recommended_products || []
        ).map((product, index) => ({
          id: `${
            product.product ||
            product.name ||
            'product'
          }-${index}`,

          name:
            product.product ||
            product.name ||
            'Recommended product',

          image_emoji:
            product.image_emoji || '🌿',

          price:
            product.offer?.new_price ??
            product.price ??
            '',

          currency:
            product.currency || 'TND',

          reason:
            product.reason || '',

          category:
            product.category ||
            'Shifa match',

          benefits:
            product.benefits || [],

          loyalty:
            product
              .loyalty_recommendation ||
            null,
        }));

        setProducts(mappedProducts);

        setMeals(
          recommendationData
            .meal_recommendations?.length
            ? recommendationData
                .meal_recommendations
            : FALLBACK_MEALS
        );

        setExercises(
          recommendationData
            .exercise_recommendations ||
            []
        );

        setDailyActions(
          recommendationData
            .daily_actions || []
        );

        setWarnings(
          recommendationData.warnings ||
            []
        );

        setPriorityFocus(
          recommendationData
            .priority_focus || ''
        );

        setProfileSummary(
          recommendationData
            .profile_summary || null
        );

        setAiTip(
          recommendationData
            .motivation_message ||
            recommendationData
              .behavioral_insight ||
            'Stay consistent with your wellness goals today!'
        );
      } catch (recommendationError) {
        console.log(
          'RECOMMEND ERROR:',
          recommendationError
        );

        setProducts([]);
        setMeals(FALLBACK_MEALS);
        setExercises([]);
        setDailyActions([]);
        setWarnings([]);

        setAiTip(
          'Your personalized plan is temporarily unavailable.'
        );
      }


      // =========================
      // DASHBOARD
      // =========================

      try {
        const dashboardResponse =
          await fetch(
            `${API_URL}/dashboard/${user.id}`
          );

        const rawDashboard =
          await dashboardResponse.text();

        if (!dashboardResponse.ok) {
          throw new Error(
            `Dashboard API failed (${dashboardResponse.status}): ${rawDashboard}`
          );
        }

        setDashboard(
          JSON.parse(rawDashboard)
        );
      } catch (dashboardError) {
        console.log(
          'DASHBOARD ERROR:',
          dashboardError
        );

        setDashboard(null);
      }
    } catch (error) {
      console.log(
        'HOME FETCH ERROR:',
        error
      );

      setMeals(FALLBACK_MEALS);

      setAiTip(
        'Stay consistent with your wellness goals today!'
      );
    } finally {
      setLoading(false);
    }
  };


  const submitCheckIn = async () => {
    if (
      !checkIn.ate &&
      !checkIn.feeling &&
      !checkIn.exercise
    ) {
      Alert.alert(
        t('home.checkinTitle'),
        t('home.checkinNeedDetail')
      );

      return;
    }

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        return;
      }

      /*
       * Replace 0 with the value captured
       * automatically by your Steps screen.
       */
      const automaticSteps = 0;

      const checkinResponse =
        await fetch(
          `${API_URL}/checkin`,
          {
            method: 'POST',

            headers: {
              'Content-Type':
                'application/json',
            },

            body: JSON.stringify({
              user_id: user.id,

              meals_today:
                checkIn.ate ||
                'Not specified',

              activity_today:
                checkIn.exercise ||
                'Not specified',

              mood:
                checkIn.feeling || '',

              age:
                Number(profile?.age) ||
                0,

              weight:
                Number(
                  profile?.weight
                ) || 0,

              height:
                Number(
                  profile?.height
                ) || 0,

              starting_weight:
                Number(
                  profile?.starting_weight
                ) ||
                Number(
                  profile?.weight
                ) ||
                null,

              target_weight:
                Number(
                  profile?.target_weight
                ) || null,

              sex:
                profile?.sex || '',

              medical_conditions:
                profile
                  ?.medical_conditions ||
                [],

              goals: normalizeGoals(
                profile?.goals
              ),

              language:
                profile?.language ||
                'ar',

              daily_steps:
                automaticSteps,
            }),
          }
        );

      const rawCheckin =
        await checkinResponse.text();

      if (!checkinResponse.ok) {
        throw new Error(
          `Check-in API failed (${checkinResponse.status}): ${rawCheckin}`
        );
      }

      const checkinData =
        JSON.parse(rawCheckin);

      setCheckinResult(
        checkinData.current_checkin ||
          checkinData
      );

      setCheckInVisible(false);

      setCheckIn({
        ate: '',
        feeling: '',
        exercise: '',
      });

      const currentCheckin =
        checkinData.current_checkin ||
        {};

      let message =
        'Your check-in analysis is ready. +10 points earned!';

      if (
        currentCheckin.product_hint
      ) {
        message +=
          `\n\n💊 Shifa suggests: ` +
          currentCheckin.product_hint;
      }

      if (
        currentCheckin
          .energy_estimation
          ?.insight_message
      ) {
        message +=
          `\n\n✨ ` +
          currentCheckin
            .energy_estimation
            .insight_message;
      }

      Alert.alert(
        '✅ ' + t('home.checkinSaved'),
        message
      );

      await fetchData();
    } catch (error) {
      console.log(
        'CHECK-IN ERROR:',
        error
      );

      Alert.alert(
        t('common.error'),
        t('common.tryAgain')
      );
    }
  };


  // =========================
  // DATA PREPARATION
  // =========================

  const mainGoal =
    normalizeGoals(
      profile?.goals
    )[0] || null;

  const workout =
    exercises[0] || null;

  const allMeals = meals || [];

  const featuredMeal =
    allMeals[0] || null;

  const energy =
    checkinResult
      ?.energy_estimation || {};

  const structuredEnergy =
    checkinResult
      ?.structured_energy || {};

  const weightGoal =
    dashboard?.weight_goal_progress || null;
  
  const hasWeightGoal =
    Boolean(weightGoal) &&
    weightGoal.status !== 'missing_data' &&
    Number.isFinite(
      Number(weightGoal.target_weight)
    ) &&
    Number(weightGoal.target_weight) > 0;
  const remaining = Number(weightGoal?.remaining_kg ?? 0);
  const loyaltyProgress =
    dashboard?.loyalty;

  /*
   * The Supabase loyalty table is the single source of truth:
   * quiz, check-in, chat, meal scan and orders all write to it.
   * The dashboard endpoint keeps a separate counter, so it is only
   * used as a fallback when the profile row has not loaded yet.
   */
  const points =
    loyalty?.points ??
    loyaltyProgress?.points ??
    0;
  const loyaltyMessage =
    loyaltyProgress?.message ||
    loyalty?.message ||
    (
      loyaltyProgress?.next_level
        ? `You are ${loyaltyProgress.points_to_next_level} points away from ${loyaltyProgress.next_level}.`
        : loyaltyProgress
          ? 'You have reached the highest loyalty level.'
          : ''
    );
  const weeklyMetrics =
    dashboard?.weekly_metrics;

  const weeklySummary =
    dashboard?.weekly_ai_summary;

  const graphs =
    dashboard?.graphs || {};


  const latestCalories =
    graphs.calories?.[
      graphs.calories.length - 1
    ] || null;

  const latestActivity =
    graphs.activity?.[
      graphs.activity.length - 1
    ] || null;

  const latestConsistency =
    graphs.consistency?.[
      graphs.consistency.length - 1
    ] || null;

  const latestTrend =
    graphs.weight_trend?.[
      graphs.weight_trend.length - 1
    ] || null;


  const caloriesIn =
    energy.estimated_calories_in ??
    latestCalories?.calories_in ??
    null;

  const caloriesBurned =
    energy
      .estimated_calories_burned ??
    energy
      .estimated_total_calories_burned ??
    latestCalories
      ?.calories_burned ??
    null;

  const netCalories =
    energy.estimated_net_calories ??
    latestCalories?.net_calories ??
    null;

  const steps =
    structuredEnergy.steps ??
    latestActivity?.steps ??
    profileSummary
      ?.average_steps_last_7_days ??
    null;

  const consistency =
    checkinResult
      ?.consistency_score ??
    latestConsistency
      ?.consistency_score ??
    profileSummary
      ?.consistency_score ??
    null;

  const weeklyChange =
    energy
      .estimated_weekly_weight_change_kg ??
    latestTrend
      ?.estimated_weekly_change_kg ??
    null;

  const weightTrend =
    energy.weight_trend ??
    latestTrend?.trend ??
    null;


  const visibleAchievements =
    useMemo(() => {
      const achievements = [];

      const activeDays =
        weeklyMetrics
          ?.current_checkin_days || 0;

      if (activeDays >= 7) {
        achievements.push({
          emoji: '🔥',
          title: '7 {t('home.activeDays')}',
          subtitle:
            'Weekly consistency',
        });
      }

      if (
        consistency !== null &&
        consistency !== undefined &&
        consistency >= 80
      ) {
        achievements.push({
          emoji: '🥇',
          title: 'High consistency',
          subtitle:
            `${Math.round(
              consistency
            )}% score`,
        });
      }

      if (
        loyaltyProgress
          ?.current_level &&
        loyaltyProgress
          .current_level !==
          'Bronze'
      ) {
        achievements.push({
          emoji: '🏆',
          title:
            `${loyaltyProgress.current_level} level`,
          subtitle:
            'Loyalty milestone',
        });
      }

      if (
        hasWeightGoal &&
        weightGoal
          .progress_percent >= 50
      ) {
        achievements.push({
          emoji: '⚖️',
          title:
            `${Math.round(
              weightGoal
                .progress_percent
            )}% achieved`,
          subtitle:
            'Weight goal progress',
        });
      }

      return achievements.slice(
        0,
        3
      );
    }, [
      consistency,
      hasWeightGoal,
      loyaltyProgress
        ?.current_level,
      weeklyMetrics
        ?.current_checkin_days,
      weightGoal
        ?.progress_percent,
    ]);


  if (loading) {
    return (
      <View
        style={
          styles.loadingContainer
        }
      >
        <ActivityIndicator
          size="large"
          color="#00A77B"
        />
      </View>
    );
  }


  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={
          styles.content
        }
        showsVerticalScrollIndicator={
          false
        }
      >
        {/* HEADER */}

        <View style={styles.header}>
          <View>
            <Text
              style={styles.greeting}
            >
              {greeting},
            </Text>

            <Text
              style={styles.userName}
            >
              {profile?.name ||
                'Welcome'}{' '}
              👋
            </Text>
          </View>

          <TouchableOpacity
            style={
              styles.avatarButton
            }
            onPress={() =>
              navigation.navigate(
                'Chat'
              )
            }
          >
            <Text
              style={
                styles.avatarEmoji
              }
            >
              🤖
            </Text>
          </TouchableOpacity>
        </View>


        {/* HERO */}

        <View style={styles.heroCard}>
          <View
            style={styles.heroHeader}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={
                  styles.heroEyebrow
                }
              >
                {'🤖 ' + t('home.dailyBrief')}
              </Text>

              <Text
                style={
                  styles.heroTitle
                }
              >
                {t('home.todayWithShifa')}
              </Text>
            </View>

            <View
              style={styles.livePill}
            >
              <Text
                style={
                  styles.livePillText
                }
              >
                LIVE
              </Text>
            </View>
          </View>

          <Text
            style={styles.heroTip}
          >
            {aiTip}
          </Text>

          <View
            style={
              styles.heroFocusRow
            }
          >
            <View
              style={
                styles.heroFocusItem
              }
            >
              <Text
                style={
                  styles.heroFocusLabel
                }
              >
                {'🎯 ' + t('home.yourGoal')}
              </Text>

              <Text
                style={
                  styles.heroFocusValue
                }
              >
                {formatLabel(
                  mainGoal
                )}
              </Text>
            </View>

            <View
              style={
                styles.heroDivider
              }
            />

            <View
              style={
                styles.heroFocusItem
              }
            >
              <Text
                style={
                  styles.heroFocusLabel
                }
              >
                {'🧠 ' + t('home.focusToday')}
              </Text>

              <Text
                style={
                  styles.heroFocusValue
                }
              >
                {formatLabel(
                  priorityFocus
                )}
              </Text>
            </View>
          </View>
        </View>


   
        

        {/* CHECK-IN BUTTON */}

        <TouchableOpacity
          style={styles.checkInCard}
          onPress={() =>
            setCheckInVisible(true)
          }
        >
          <View
            style={
              styles.checkInIcon
            }
          >
            <Text
              style={
                styles.checkInEmoji
              }
            >
              📋
            </Text>
          </View>

          <View style={{ flex: 1 }}>
            <Text
              style={
                styles.checkInTitle
              }
            >
              {t('home.checkinTitle')}
            </Text>

            <Text
              style={
                styles.checkInSubtitle
              }
            >
              {t('home.checkinSubtitle')}
            </Text>
          </View>

          <Text
            style={
              styles.checkInArrow
            }
          >
            ›
          </Text>
        </TouchableOpacity>


        {/* CHECK-IN RESULT */}

        {checkinResult && (
          <View style={styles.card}>
            <View
              style={
                styles.cardHeader
              }
            >
              <View>
                <Text
                  style={
                    styles.cardTitle
                  }
                >
                  📊 Today’s check-in
                </Text>

                <Text
                  style={
                    styles.cardSubtitle
                  }
                >
                  Your latest AI
                  analysis
                </Text>
              </View>

              <AiBadge text={t("home.analyzedBadge")} />
            </View>

            <View
              style={
                styles.threeMetrics
              }
            >
              <MetricCard
                emoji="🍽️"
                value={
                  caloriesIn !== null
                    ? compactNumber(
                        caloriesIn
                      )
                    : '—'
                }
                label="kcal eaten"
              />

              <MetricCard
                emoji="🔥"
                value={
                  caloriesBurned !==
                  null
                    ? compactNumber(
                        caloriesBurned
                      )
                    : '—'
                }
                label="kcal burned"
              />

              <MetricCard
                emoji="⚖️"
                value={
                  netCalories !== null
                    ? compactNumber(
                        netCalories
                      )
                    : '—'
                }
                label="kcal balance"
              />
            </View>

            {energy
              .prediction_available &&
            weeklyChange !== null ? (
              <View
                style={
                  styles.insightBox
                }
              >
                <Text
                  style={
                    styles.insightTitle
                  }
                >
                  🤖 Estimated weekly
                  trend
                </Text>

                <Text
                  style={
                    styles.insightText
                  }
                >
                  {formatLabel(
                    weightTrend
                  )}{' '}
                  • {weeklyChange}{' '}
                  kg/week
                </Text>
              </View>
            ) : (
              <View
                style={
                  styles.insightBoxMuted
                }
              >
                <Text
                  style={
                    styles.insightTextMuted
                  }
                >
                  Add a fuller day of
                  meals to unlock an
                  estimated weekly
                  trend.
                </Text>
              </View>
            )}

            {energy.insight_message ? (
              <Text
                style={
                  styles.riaInsight
                }
              >
                ✨{' '}
                {
                  energy
                    .insight_message
                }
              </Text>
            ) : null}
          </View>
        )}


        {/* DETAILED AI WORKOUT */}

        {workout ? (
          <View style={styles.workoutCard}>
            <View style={styles.workoutTop}>
              <View style={{ flex: 1 }}>
                <AiBadge text={t("home.coachBadge")} />

                <Text style={styles.workoutEyebrow}>
                  🧠 PERSONALIZED FOR TODAY
                </Text>
              </View>

              <View style={styles.workoutMainEmojiBox}>
                <Text style={styles.workoutIcon}>
                  🏋️
                </Text>
              </View>
            </View>

            <Text style={styles.workoutTitle}>
              {workout.title}
            </Text>

            {workout.description ? (
              <Text style={styles.workoutDescription}>
                {workout.description}
              </Text>
            ) : null}

            <View style={styles.chipRow}>
              {workout.duration ? (
                <View style={styles.chip}>
                  <Text style={styles.chipText}>
                    ⏱ {workout.duration}
                  </Text>
                </View>
              ) : null}

              {workout.intensity ? (
                <View style={styles.chip}>
                  <Text style={styles.chipText}>
                    🔥 {workout.intensity}
                  </Text>
                </View>
              ) : null}

              {workout.frequency ? (
                <View style={styles.chip}>
                  <Text style={styles.chipText}>
                    📅 {workout.frequency}
                  </Text>
                </View>
              ) : null}
            </View>

            {workout.warmup ? (
              <View style={styles.workoutPhaseCard}>
                <View style={styles.workoutPhaseHeader}>
                  <View style={styles.workoutPhaseIcon}>
                    <Text style={styles.workoutPhaseEmoji}>
                      🔥
                    </Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.workoutPhaseNumber}>
                      PHASE 1
                    </Text>

                    <Text style={styles.workoutPhaseTitle}>
                      Warm-up
                    </Text>
                  </View>
                </View>

                <Text style={styles.workoutPhaseText}>
                  {workout.warmup}
                </Text>
              </View>
            ) : null}

            {(workout.main_workout || []).length > 0 ? (
              <View style={styles.workoutPhaseCard}>
                <View style={styles.workoutPhaseHeader}>
                  <View style={styles.workoutPhaseIcon}>
                    <Text style={styles.workoutPhaseEmoji}>
                      💪
                    </Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.workoutPhaseNumber}>
                      PHASE 2
                    </Text>

                    <Text style={styles.workoutPhaseTitle}>
                      Main workout
                    </Text>
                  </View>

                  <View style={styles.exerciseCountBadge}>
                    <Text style={styles.exerciseCountText}>
                      {(workout.main_workout || []).length}
                      {' exercises'}
                    </Text>
                  </View>
                </View>

                {(workout.main_workout || [])
                  .slice(
                    0,
                    workoutExpanded
                      ? undefined
                      : 3
                  )
                  .map((item, index) => (
                    <View
                      key={`${item}-${index}`}
                      style={styles.exerciseDetailedRow}
                    >
                      <View style={styles.exerciseNumber}>
                        <Text style={styles.exerciseNumberText}>
                          {index + 1}
                        </Text>
                      </View>

                      <View style={styles.exerciseTextContainer}>
                        <Text style={styles.exerciseText}>
                          {item}
                        </Text>
                      </View>

                      <Text style={styles.exerciseDoneIcon}>
                        ○
                      </Text>
                    </View>
                  ))}

                {(workout.main_workout || []).length > 3 ? (
                  <TouchableOpacity
                    style={styles.expandButton}
                    onPress={() =>
                      setWorkoutExpanded(
                        current => !current
                      )
                    }
                  >
                    <Text style={styles.expandButtonText}>
                      {workoutExpanded
                        ? 'Show fewer exercises ↑'
                        : `View all ${
                            (
                              workout.main_workout ||
                              []
                            ).length
                          } exercises ↓`}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            {workout.cooldown ? (
              <View style={styles.workoutPhaseCard}>
                <View style={styles.workoutPhaseHeader}>
                  <View style={styles.workoutPhaseIcon}>
                    <Text style={styles.workoutPhaseEmoji}>
                      🧘
                    </Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.workoutPhaseNumber}>
                      PHASE 3
                    </Text>

                    <Text style={styles.workoutPhaseTitle}>
                      Cool-down
                    </Text>
                  </View>
                </View>

                <Text style={styles.workoutPhaseText}>
                  {workout.cooldown}
                </Text>
              </View>
            ) : null}

            {workout.reason ? (
              <View style={styles.aiReasonBox}>
                <View style={styles.aiReasonHeader}>
                  <Text style={styles.aiReasonEmoji}>
                    ✨
                  </Text>

                  <Text style={styles.aiReasonTitle}>
                    Why Shifa chose this workout
                  </Text>
                </View>

                <Text style={styles.aiReasonText}>
                  {workout.reason}
                </Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => {
                setWorkoutExpanded(true);

                Alert.alert(
                  '🏋️ Workout ready',
                  'Your complete workout is displayed. You can follow each phase in order.'
                );
              }}
            >
              <Text style={styles.primaryButtonText}>
                Start today’s workout →
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyEmoji}>
              🏋️
            </Text>

            <Text style={styles.emptyTitle}>
              No workout recommendation yet
            </Text>

            <Text style={styles.emptyText}>
              Complete your profile or daily check-in to receive a personalized workout.
            </Text>
          </View>
        )}

        {/* ALL AI MEAL RECOMMENDATIONS */}

        {allMeals.length > 0 ? (
          <View style={styles.mealPlanCard}>
            <View style={styles.cardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>
                  {'🍽️ ' + t('home.mealRecommendations')}
                </Text>

                <Text style={styles.cardSubtitle}>
                  Personalized ideas based on your profile, goal and recent activity
                </Text>
              </View>

              <AiBadge text={t("home.nutritionBadge")} />
            </View>

            <View style={styles.mealPlanSummary}>
              <View style={styles.mealPlanSummaryIcon}>
                <Text style={styles.mealPlanSummaryEmoji}>
                  🤖
                </Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.mealPlanSummaryTitle}>
                  Shifa prepared {allMeals.length}{' '}
                  meal recommendation
                  {allMeals.length === 1
                    ? ''
                    : 's'} for you
                </Text>

                <Text style={styles.mealPlanSummaryText}>
                  Choose one or combine the ideas according to your day.
                </Text>
              </View>
            </View>

            {(mealsExpanded
              ? allMeals
              : allMeals.slice(0, 2)
            ).map((meal, index) => (
              <View
                key={`${meal.title || meal.name}-${index}`}
                style={styles.fullMealCard}
              >
                <View style={styles.fullMealTop}>
                  <View style={styles.mealNumberCircle}>
                    <Text style={styles.mealNumberText}>
                      {index + 1}
                    </Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.mealTypeLabel}>
                      MEAL IDEA {index + 1}
                    </Text>

                    <Text style={styles.fullMealTitle}>
                      {meal.title ||
                        meal.name ||
                        'Meal recommendation'}
                    </Text>
                  </View>

                  <View style={styles.mealAiPill}>
                    <Text style={styles.mealAiPillText}>
                      ✨ Meal
                    </Text>
                  </View>
                </View>

                {meal.recommendation ? (
                  <View style={styles.mealRecommendationBox}>
                    <Text style={styles.mealRecommendationLabel}>
                      🍴 Recommendation
                    </Text>

                    <Text style={styles.mealRecommendationText}>
                      {meal.recommendation}
                    </Text>
                  </View>
                ) : null}

                {meal.reason ? (
                  <View style={styles.mealReasonBox}>
                    <Text style={styles.mealReasonTitle}>
                      🧠 Why it fits your plan
                    </Text>

                    <Text style={styles.mealReasonText}>
                      {meal.reason}
                    </Text>
                  </View>
                ) : null}
              </View>
            ))}

            {allMeals.length > 2 ? (
              <TouchableOpacity
                style={styles.mealsExpandButton}
                onPress={() =>
                  setMealsExpanded(
                    current => !current
                  )
                }
              >
                <Text style={styles.mealsExpandButtonText}>
                  {mealsExpanded
                    ? 'Show fewer meal ideas ↑'
                    : `View all ${allMeals.length} meal recommendations ↓`}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyEmoji}>
              🍽️
            </Text>

            <Text style={styles.emptyTitle}>
              No meal recommendation yet
            </Text>

            <Text style={styles.emptyText}>
              Complete your profile to receive personalized meal ideas.
            </Text>
          </View>
        )}
        

        {/* DAILY AI ACTIONS */}

        {dailyActions.length > 0 ? (
          <View style={styles.actionsCard}>
            <View style={styles.cardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>
                  {'✅ ' + t('home.todayActions')}
                </Text>

                <Text style={styles.cardSubtitle}>
                  {t('home.actionsSubtitle')}
                </Text>
              </View>

              <AiBadge text={t("home.actionsBadge")} />
            </View>

            {dailyActions.map((item, index) => {
              const actionText =
                typeof item === 'string'
                  ? item
                  : item.action;

              const reasonText =
                typeof item === 'string'
                  ? ''
                  : item.reason;

              return (
                <View
                  key={`${actionText}-${index}`}
                  style={styles.actionItem}
                >
                  <View style={styles.actionNumber}>
                    <Text style={styles.actionNumberText}>
                      {index + 1}
                    </Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.actionText}>
                      {actionText}
                    </Text>

                    {reasonText ? (
                      <Text style={styles.actionReason}>
                        ✨ {reasonText}
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {/* WEEKLY SUMMARY */}

        {(weeklySummary ||
          weeklyMetrics) && (
          <View
            style={
              styles.weeklyCard
            }
          >
            <View
              style={
                styles.cardHeader
              }
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={
                    styles.cardTitle
                  }
                >
                  {'✨ ' + t('home.yourWeek')}
                </Text>

                <Text
                  style={
                    styles.cardSubtitle
                  }
                >
                  {t('home.weekTrends')}
                </Text>
              </View>

              <AiBadge text={t("home.weeklyInsight")} />
            </View>

            <View
              style={
                styles.weeklyStatsRow
              }
            >
              <View
                style={
                  styles.weeklyStat
                }
              >
                <Text
                  style={
                    styles
                      .weeklyStatValue
                  }
                >
                  {weeklyMetrics
                    ?.current_checkin_days ??
                    0}
                </Text>

                <Text
                  style={
                    styles
                      .weeklyStatLabel
                  }
                >
                  {t('home.activeDays')}
                </Text>
              </View>

              <View
                style={
                  styles.weeklyStat
                }
              >
                <Text
                  style={
                    styles
                      .weeklyStatValue
                  }
                >
                  {weeklyMetrics
                    ?.activity_change_percent !==
                    null &&
                  weeklyMetrics
                    ?.activity_change_percent !==
                    undefined
                    ? `${
                        weeklyMetrics
                          .activity_change_percent >
                        0
                          ? '+'
                          : ''
                      }${
                        weeklyMetrics
                          .activity_change_percent
                      }%`
                    : '—'}
                </Text>

                <Text
                  style={
                    styles
                      .weeklyStatLabel
                  }
                >
                  {t('home.activityChange')}
                </Text>
              </View>

              <View
                style={
                  styles.weeklyStat
                }
              >
                <Text
                  style={
                    styles
                      .weeklyStatValue
                  }
                >
                  {weeklyMetrics
                    ?.current_sugar_days ??
                    0}
                </Text>

                <Text
                  style={
                    styles
                      .weeklyStatLabel
                  }
                >
                  {t('home.sugarDays')}
                </Text>
              </View>
            </View>

            {weeklySummary ? (
              <View
                style={
                  styles.weeklyInsightBox
                }
              >
                <Text
                  style={
                    styles
                      .weeklyInsightTitle
                  }
                >
                  {'🤖 ' + t('home.shifaInsight')}
                </Text>

                <Text
                  style={
                    styles
                      .weeklyInsightText
                  }
                >
                  {weeklySummary}
                </Text>
              </View>
            ) : null}
          </View>
        )}


        {/* AI LOYALTY COACH */}

        <View style={styles.loyaltyCard}>
          <View style={styles.loyaltyTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.loyaltyCoachLabel}>
                {'⭐ ' + t('home.loyaltyCoach')}
              </Text>

              <Text style={styles.loyaltyLevel}>
                {loyaltyProgress?.current_level ||
                  loyalty?.level ||
                  'Bronze'}{' '}
                member
              </Text>

              <Text style={styles.loyaltyPoints}>
                {points} pts
              </Text>
            </View>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() =>
                navigation.navigate(
                  'Rewards'
                )
              }
            >
              <Text style={styles.secondaryButtonText}>
                {t('profile.viewRewards') + (isRTL ? ' ←' : ' →')}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width:
                    `${clampPercent(
                      loyaltyProgress
                        ?.progress_percent ||
                        0
                    )}%`,
                },
              ]}
            />
          </View>

          <View style={styles.loyaltyProgressRow}>
            <Text style={styles.supportText}>
              {loyaltyProgress?.next_level
                ? `${loyaltyProgress.points_to_next_level} points to ${loyaltyProgress.next_level}`
                : loyaltyProgress
                  ? 'Highest loyalty level reached 🏆'
                  : 'Loyalty details are temporarily unavailable.'}
            </Text>

            {loyaltyProgress?.progress_percent !==
              null &&
            loyaltyProgress?.progress_percent !==
              undefined ? (
              <Text style={styles.loyaltyProgressPercent}>
                {Math.round(
                  loyaltyProgress.progress_percent
                )}
                %
              </Text>
            ) : null}        
          </View>

          {loyaltyMessageVisible &&
          loyaltyMessage ? (
            <View style={styles.loyaltyMessageBox}>
              <View style={styles.loyaltyMessageHeader}>
                <Text style={styles.loyaltyMessageEmoji}>
                  🤖
                </Text>

                <Text style={styles.loyaltyMessageTitle}>
                  {t('home.loyaltyInsight')}
                </Text>
              </View>

              <Text style={styles.loyaltyMessageText}>
                {loyaltyMessage}
              </Text>
            </View>
          ) : null}

          <View style={styles.earningOpportunities}>
            <Text style={styles.earningTitle}>
              {'✨ ' + t('home.earningOpportunities')}
            </Text>

            <View style={styles.earningRow}>
              <View style={styles.earningIconBox}>
                <Text style={styles.earningEmoji}>
                  📋
                </Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.earningAction}>
                  {t('home.earnCheckin')}
                </Text>

                <Text style={styles.earningDescription}>
                  {t('home.earnCheckinDesc')}
                </Text>
              </View>

              <Text style={styles.earningPoints}>
                +10 pts
              </Text>
            </View>

            {products.some(
              product =>
                Number(
                  product.loyalty
                    ?.reward_points || 0
                ) > 0
            ) ? (
              <View style={styles.earningRow}>
                <View style={styles.earningIconBox}>
                  <Text style={styles.earningEmoji}>
                    🎁
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.earningAction}>
                    Explore a recommended product
                  </Text>

                  <Text style={styles.earningDescription}>
                    Some AI-selected products provide bonus loyalty points
                  </Text>
                </View>

                <Text style={styles.earningPoints}>
                  Bonus
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* PRODUCTS */}

        <View
          style={styles.sectionHeader}
        >
          <View style={{ flex: 1 }}>
            <Text
              style={styles.sectionTitle}
            >
              {'🤖 ' + t('home.selectedByShifa')}
            </Text>

            <Text
              style={
                styles.sectionSubtitle
              }
            >
              Products matched to your
              interests and profile
            </Text>
          </View>

          <TouchableOpacity
            onPress={() =>
              navigation.navigate(
                'Store'
              )
            }
          >
            <Text
              style={styles.seeAll}
            >
              {t('common.seeAll') + (isRTL ? ' ←' : ' →')}
            </Text>
          </TouchableOpacity>
        </View>

        {products.length === 0 ? (
          <View
            style={styles.emptyCard}
          >
            <Text
              style={
                styles.emptyEmoji
              }
            >
              🌿
            </Text>

            <Text
              style={
                styles.emptyTitle
              }
            >
              No product match today
            </Text>

            <Text
              style={
                styles.emptyText
              }
            >
              Your meal and workout
              plan are still
              personalized for you.
            </Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={
              false
            }
            contentContainerStyle={
              styles.productsRow
            }
          >
            {products.map(product => {
              const rewardPoints =
                Number(
                  product.loyalty
                    ?.reward_points ||
                    0
                );

              return (
                <TouchableOpacity
                  key={product.id}
                  style={
                    styles.productCard
                  }
                  onPress={() =>
                    setSelectedProduct(
                      product
                    )
                  }
                >
                  <View
                    style={
                      styles.productTopRow
                    }
                  >
                    <View
                      style={
                        styles
                          .productEmojiCircle
                      }
                    >
                      <Text
                        style={
                          styles
                            .productEmoji
                        }
                      >
                        {
                          product
                            .image_emoji
                        }
                      </Text>
                    </View>

                    <AiBadge text={t("home.matchBadge")} />
                  </View>

                  <Text
                    style={
                      styles.productName
                    }
                    numberOfLines={2}
                  >
                    {product.name}
                  </Text>

                  <Text
                    style={
                      styles.productPrice
                    }
                  >
                    {product.price
                      ? `${product.price} ${product.currency}`
                      : 'View product'}
                  </Text>

                  <View
                    style={
                      styles.categoryPill
                    }
                  >
                    <Text
                      style={
                        styles
                          .categoryPillText
                      }
                      numberOfLines={1}
                    >
                      {
                        product.category
                      }
                    </Text>
                  </View>

                  {product.loyalty ? (
                    <View style={styles.productRewardBox}>
                      {rewardPoints > 0 ? (
                        <Text style={styles.productRewardTitle}>
                          🎁 +{rewardPoints} points
                        </Text>
                      ) : null}

                      {product.loyalty.message ? (
                        <Text style={styles.productRewardMessage}>
                          {product.loyalty.message}
                        </Text>
                      ) : product.loyalty.next_level ? (
                        <Text style={styles.productRewardText}>
                          {product.loyalty.points_to_next_level}
                          {' points to '}
                          {product.loyalty.next_level}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}


        {/* SAFETY */}

        {warnings.length > 0 ? (
          <TouchableOpacity
            style={styles.safetyCard}
            onPress={() =>
              setSafetyVisible(true)
            }
          >
            <View
              style={styles.safetyIcon}
            >
              <Text
                style={
                  styles.safetyEmoji
                }
              >
                🛡️
              </Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text
                style={
                  styles.safetyTitle
                }
              >
                Safety information
              </Text>

              <Text
                style={
                  styles.safetyText
                }
              >
                {warnings.length}{' '}
                recommendation
                {warnings.length === 1
                  ? ''
                  : 's'}{' '}
                to review
              </Text>
            </View>

            <Text
              style={
                styles.setupArrow
              }
            >
              ›
            </Text>
          </TouchableOpacity>
        ) : null}


        {/* INLINE DASHBOARD */}

        <View
          style={styles.sectionHeader}
        >
          <View>
            <Text
              style={styles.sectionTitle}
            >
              {'📊 ' + t('home.healthDashboard')}
            </Text>

            <Text
              style={
                styles.sectionSubtitle
              }
            >
              Your latest tracked
              signals and weekly
              trends
            </Text>
          </View>
        </View>

        <View style={styles.kpiGrid}>
          <MetricCard
            emoji="🍽️"
            value={
              caloriesIn !== null
                ? compactNumber(caloriesIn)
                : '—'
            }
            label={t("home.caloriesEaten")}
          />

          <MetricCard
            emoji="🔥"
            value={
              caloriesBurned !== null
                ? compactNumber(caloriesBurned)
                : '—'
            }
            label={t("home.caloriesBurned")}
          />

          <MetricCard
            emoji="😊"
            value={
              consistency !== null
                ? `${Math.round(consistency)}%`
                : '—'
            }
            label={t("home.consistency")}
          />

          <MetricCard
            emoji={
              weightTrend === 'possible loss'
                ? '↘'
                : weightTrend === 'possible gain'
                  ? '↗'
                  : '→'
            }
            value={
              weeklyChange !== null
                ? `${weeklyChange} kg`
                : '—'
            }
            label="weekly trend"
          />
        </View>

        <TouchableOpacity
          style={
            styles.dashboardToggle
          }
          onPress={() =>
            setDashboardExpanded(
              current => !current
            )
          }
        >
          <Text
            style={
              styles
                .dashboardToggleText
            }
          >
            {dashboardExpanded
              ? 'Hide detailed graphs'
              : 'View detailed graphs'}
          </Text>

          <Text
            style={
              styles
                .dashboardToggleArrow
            }
          >
            {dashboardExpanded
              ? '⌃'
              : '⌄'}
          </Text>
        </TouchableOpacity>


        {dashboardExpanded && (
          <View
            style={
              styles.graphsContainer
            }
          >
            <View
              style={styles.graphCard}
            >
              <View
                style={
                  styles.graphHeader
                }
              >
                <Text
                  style={
                    styles.graphTitle
                  }
                >
                  🔥 Calories
                </Text>

                <Text
                  style={
                    styles.graphSubtitle
                  }
                >
                  Last 7 days
                </Text>
              </View>

              <MiniBarChart
                data={graphs.calories}
                valueKey="calories_in"
              />
            </View>
             
            <View style={styles.graphCard}>
               <View style={styles.graphHeader}>
                  <Text style={styles.graphTitle}>
                     🔥 Calories burned
                  </Text>

                  <Text style={styles.graphSubtitle}>
                     Last 7 days
                  </Text>
               </View>

               <MiniBarChart
                  data={graphs.calories}
                  valueKey="calories_burned"
               />
            </View> 
        

            <View
              style={styles.graphCard}
            >
              <View
                style={
                  styles.graphHeader
                }
              >
                <Text
                  style={
                    styles.graphTitle
                  }
                >
                  ⚖️ Weight
                </Text>

                <Text
                  style={
                    styles.graphSubtitle
                  }
                >
                  Weight history
                </Text>
              </View>

              <MiniBarChart
                data={graphs.weight}
                valueKey="weight"
                unit="kg"
              />
            </View>

            <View
              style={styles.graphCard}
            >
              <View
                style={
                  styles.graphHeader
                }
              >
                <Text
                  style={
                    styles.graphTitle
                  }
                >
                  😊 Consistency
                </Text>

                <Text
                  style={
                    styles.graphSubtitle
                  }
                >
                  Daily score
                </Text>
              </View>

              <MiniBarChart
                data={
                  graphs.consistency
                }
                valueKey="consistency_score"
                unit="%"
              />
            </View>

            <View
              style={styles.graphCard}
            >
              <View
                style={
                  styles.graphHeader
                }
              >
                <Text
                  style={
                    styles.graphTitle
                  }
                >
                  📋 Check-ins
                </Text>

                <Text
                  style={
                    styles.graphSubtitle
                  }
                >
                  {t('home.checkinTitle')} count
                </Text>
              </View>

              <MiniBarChart
                data={graphs.checkins}
                valueKey="checkin_count"
              />
            </View>
          </View>
        )}


        {/* QUICK ACTIONS */}

        <View
          style={styles.sectionHeader}
        >
          <View>
            <Text
              style={styles.sectionTitle}
            >
              {t('home.quickActions')}
            </Text>

            <Text
              style={
                styles.sectionSubtitle
              }
            >
              Continue your wellness
              journey
            </Text>
          </View>
        </View>

        <View style={styles.quickActions}>
          {[
            {
              emoji: '🤖',
              label: t('home.askShifa'),
              route: 'Chat',
            },
            {
              emoji: '📸',
              label: t('home.scanMeal'),
              route: 'Meal',
            },
            {
              emoji: '👟',
              label: t('home.steps'),
              route: 'Steps',
            },
            {
              emoji: '📖',
              label: t('home.journal'),
              route: 'Journal',
            },
            {
              emoji: '🎯',
              label: hasWeightGoal
                ? t('home.weightGoal')
                : t('home.setWeightGoal'),
              route: 'Profile',
              isWeightGoal: true,
            },
            {
              emoji: '👥',
              label: t('home.community'),
              route: 'Community',
            },
          ].map(item => (
            <TouchableOpacity
              key={`${item.route}-${item.label}`}
              style={[
                styles.quickAction,
                item.isWeightGoal &&
                  hasWeightGoal &&
                  styles.weightGoalQuickAction,
              ]}
              onPress={() =>
                navigation.navigate(item.route)
              }
            >
              <Text style={styles.quickActionEmoji}>
                {item.emoji}
              </Text>
        
              <Text style={styles.quickActionLabel}>
                {item.label}
              </Text>
        
              {item.isWeightGoal && hasWeightGoal ? (
                <>
                  <Text style={styles.quickActionProgress}>
                    {Math.round(
                      Number(weightGoal.progress_percent) || 0
                    )}
                    % completed
                  </Text>

                  <View style={styles.quickProgressTrack}>
                    <View
                      style={[
                        styles.quickProgressFill,
                        {
                          width: `${clampPercent(
                            weightGoal.progress_percent
                          )}%`,
                        },
                      ]}
                    />
                  </View>

                  <Text style={styles.quickActionRemaining}>
                    {weightGoal.current_weight ?? profile?.weight ?? '—'} kg
                    {' → '}
                    {weightGoal.target_weight ?? '—'} kg
                  </Text>

                  

                  <Text style={styles.quickActionRemaining}>
                    {remaining <= 0
                      ? '🎉 Goal achieved!'
                      : `${remaining.toFixed(1)} kg remaining`}
                  </Text>
                </>
              ) : null}

              {item.isWeightGoal && !hasWeightGoal ? (
                <Text style={styles.quickActionRemaining}>
                  Add your target weight
                </Text>
              ) : null}
            </TouchableOpacity>
          ))}
        </View>

        {/* ACHIEVEMENTS */}

        {visibleAchievements.length >
        0 ? (
          <>
            <View
              style={
                styles.sectionHeader
              }
            >
              <View>
                <Text
                  style={
                    styles.sectionTitle
                  }
                >
                  🏆 Achievements
                </Text>

                <Text
                  style={
                    styles
                      .sectionSubtitle
                  }
                >
                  Real milestones from
                  your activity
                </Text>
              </View>
            </View>

            <View
              style={
                styles.achievementsRow
              }
            >
              {visibleAchievements.map(
                item => (
                  <View
                    key={item.title}
                    style={
                      styles
                        .achievementCard
                    }
                  >
                    <Text
                      style={
                        styles
                          .achievementEmoji
                      }
                    >
                      {item.emoji}
                    </Text>

                    <Text
                      style={
                        styles
                          .achievementTitle
                      }
                    >
                      {item.title}
                    </Text>

                    <Text
                      style={
                        styles
                          .achievementSubtitle
                      }
                    >
                      {item.subtitle}
                    </Text>
                  </View>
                )
              )}
            </View>
          </>
        ) : null}


        {/* PROFILE */}

        <View
          style={styles.sectionHeader}
        >
          <View style={{ flex: 1 }}>
            <Text
              style={styles.sectionTitle}
            >
              Your profile
            </Text>

            <Text
              style={
                styles.sectionSubtitle
              }
            >
              Data used for your
              personalization
            </Text>
          </View>

          <TouchableOpacity
            onPress={() =>
              navigation.navigate(
                'Profile'
              )
            }
          >
            <Text
              style={styles.seeAll}
            >
              Edit →
            </Text>
          </TouchableOpacity>
        </View>

        <View
          style={styles.profileRow}
        >
          <MetricCard
            emoji="⚖️"
            value={`${profile?.weight || '—'}${profile?.weight_unit || 'kg'}`}
            label="weight"
          />

          <MetricCard
            emoji="📏"
            value={`${profile?.height || '—'}${profile?.height_unit || 'cm'}`}
            label="height"
          />

          <MetricCard
            emoji="🎯"
            value={formatLabel(
              mainGoal
            )}
            label="main goal"
            accent
          />
        </View>

        <View style={{ height: 120 }} />
      </ScrollView>


      {/* FLOATING CHAT */}

      <TouchableOpacity
        style={styles.floatingChat}
        onPress={() =>
          navigation.navigate('Chat')
        }
      >
        <Text
          style={
            styles.floatingChatText
          }
        >
          💬 {t('home.askShifa')}
        </Text>
      </TouchableOpacity>


      {/* CHECK-IN MODAL */}

      <Modal
        visible={checkInVisible}
        animationType="slide"
        transparent
        onRequestClose={() =>
          setCheckInVisible(false)
        }
      >
        <View
          style={styles.modalOverlay}
        >
          <View
            style={styles.modalSheet}
          >
            <View
              style={
                styles.modalHeader
              }
            >
              <View>
                <Text
                  style={
                    styles.modalTitle
                  }
                >
                  {t('home.checkinTitle')}
                </Text>

                <Text
                  style={
                    styles
                      .modalSubtitle
                  }
                >
                  Help Shifa understand
                  your day
                </Text>
              </View>

              <TouchableOpacity
                onPress={() =>
                  setCheckInVisible(
                    false
                  )
                }
              >
                <Text
                  style={
                    styles.modalClose
                  }
                >
                  ✕
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={
                false
              }
            >
              <Text
                style={
                  styles.inputLabel
                }
              >
                {t('home.whatAte')}
              </Text>

              <TextInput
                style={[
                  styles.input,
                  styles.multilineInput,
                ]}
                placeholder={t('home.atePlaceholder')}
                placeholderTextColor="#B6B6B6"
                value={checkIn.ate}
                onChangeText={value =>
                  setCheckIn(
                    previous => ({
                      ...previous,
                      ate: value,
                    })
                  )
                }
                multiline
              />

              <Text
                style={
                  styles.inputLabel
                }
              >
                {t('home.didMove')}
              </Text>

              <TextInput
                style={styles.input}
                placeholder={t('home.movePlaceholder')}
                placeholderTextColor="#B6B6B6"
                value={
                  checkIn.exercise
                }
                onChangeText={value =>
                  setCheckIn(
                    previous => ({
                      ...previous,
                      exercise: value,
                    })
                  )
                }
              />

              <Text
                style={
                  styles.inputLabel
                }
              >
                {t('home.howFeeling')}
              </Text>

              <View
                style={
                  styles.feelingRow
                }
              >
                {[
                  '😔',
                  '😐',
                  '🙂',
                  '😊',
                  '🤩',
                ].map(emoji => (
                  <TouchableOpacity
                    key={emoji}
                    style={[
                      styles
                        .feelingButton,

                      checkIn.feeling ===
                        emoji &&
                        styles
                          .feelingButtonActive,
                    ]}
                    onPress={() =>
                      setCheckIn(
                        previous => ({
                          ...previous,
                          feeling:
                            emoji,
                        })
                      )
                    }
                  >
                    <Text
                      style={
                        styles
                          .feelingEmoji
                      }
                    >
                      {emoji}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={
                  styles.primaryButton
                }
                onPress={submitCheckIn}
              >
                <Text
                  style={
                    styles
                      .primaryButtonText
                  }
                >
                  {t('home.saveCheckin')}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>


      {/* PRODUCT MODAL */}

      <Modal
        visible={Boolean(
          selectedProduct
        )}
        animationType="slide"
        transparent
        onRequestClose={() =>
          setSelectedProduct(null)
        }
      >
        <View
          style={styles.modalOverlay}
        >
          <View
            style={styles.modalSheet}
          >
            <View
              style={
                styles.modalHeader
              }
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={
                    styles.modalTitle
                  }
                >
                  {
                    selectedProduct
                      ?.image_emoji
                  }{' '}
                  {
                    selectedProduct
                      ?.name
                  }
                </Text>

                <Text
                  style={
                    styles
                      .modalSubtitle
                  }
                >
                  Personalized product
                  insight
                </Text>
              </View>

              <TouchableOpacity
                onPress={() =>
                  setSelectedProduct(
                    null
                  )
                }
              >
                <Text
                  style={
                    styles.modalClose
                  }
                >
                  ✕
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={
                false
              }
            >
              <AiBadge text="Why Shifa selected this" />

              <Text
                style={
                  styles.modalSectionTitle
                }
              >
                 Shifa match
              </Text>

              <Text
                style={
                  styles.modalBodyText
                }
              >
                {selectedProduct
                  ?.reason ||
                  'Selected from your profile and recent interests.'}
              </Text>

              {selectedProduct
                ?.benefits?.length >
              0 ? (
                <>
                  <Text
                    style={
                      styles
                        .modalSectionTitle
                    }
                  >
                    🌿 Key benefits
                  </Text>

                  {selectedProduct.benefits
                    .slice(0, 3)
                    .map(
                      (
                        benefit,
                        index
                      ) => (
                        <Text
                          key={`${benefit}-${index}`}
                          style={
                            styles
                              .modalBullet
                          }
                        >
                          • {benefit}
                        </Text>
                      )
                    )}
                </>
              ) : null}

              {Number(
                selectedProduct
                  ?.loyalty
                  ?.reward_points ||
                  0
              ) > 0 ? (
                <View
                  style={
                    styles.modalRewardBox
                  }
                >
                  <Text
                    style={
                      styles
                        .modalRewardTitle
                    }
                  >
                    🎁 +
                    {
                      selectedProduct
                        .loyalty
                        .reward_points
                    }{' '}
                    loyalty points
                  </Text>

                  <Text
                    style={
                      styles
                        .modalRewardText
                    }
                  >
                    {
                      selectedProduct
                        .loyalty
                        .points_to_next_level
                    }{' '}
                    points left to{' '}
                    {
                      selectedProduct
                        .loyalty
                        .next_level
                    }
                  </Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={
                  styles.primaryButton
                }
                onPress={() => {
                  setSelectedProduct(
                    null
                  );

                  navigation.navigate(
                    'Store'
                  );
                }}
              >
                <Text
                  style={
                    styles
                      .primaryButtonText
                  }
                >
                  View product →
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>


      {/* SAFETY MODAL */}

      <Modal
        visible={safetyVisible}
        animationType="slide"
        transparent
        onRequestClose={() =>
          setSafetyVisible(false)
        }
      >
        <View
          style={styles.modalOverlay}
        >
          <View
            style={styles.modalSheet}
          >
            <View
              style={
                styles.modalHeader
              }
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={
                    styles.modalTitle
                  }
                >
                  🛡️ Safety
                  information
                </Text>

                <Text
                  style={
                    styles
                      .modalSubtitle
                  }
                >
                  Important guidance
                  for your
                  recommendations
                </Text>
              </View>

              <TouchableOpacity
                onPress={() =>
                  setSafetyVisible(
                    false
                  )
                }
              >
                <Text
                  style={
                    styles.modalClose
                  }
                >
                  ✕
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={
                false
              }
            >
              {warnings.map(
                (
                  warning,
                  index
                ) => (
                  <View
                    key={`${warning}-${index}`}
                    style={
                      styles.warningRow
                    }
                  >
                    <Text
                      style={
                        styles
                          .warningNumber
                      }
                    >
                      {index + 1}
                    </Text>

                    <Text
                      style={
                        styles
                          .warningText
                      }
                    >
                      {warning}
                    </Text>
                  </View>
                )
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}


const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F6F8F7',
  },

  container: {
    flex: 1,
  },

  content: {
    paddingBottom: 32,
  },

  loadingContainer: {
    flex: 1,
    backgroundColor: '#F6F8F7',
    alignItems: 'center',
    justifyContent: 'center',
  },


  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 22,
    paddingTop: 58,
    paddingBottom: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  greeting: {
    fontSize: 14,
    color: '#8A8A8A',
    marginBottom: 2,
  },

  userName: {
    fontSize: 26,
    fontWeight: '800',
    color: '#1C1C1E',
  },

  avatarButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatarEmoji: {
    fontSize: 25,
  },


  heroCard: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: '#00A77B',
    borderRadius: 24,
    padding: 20,
  },

  heroHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },

  heroEyebrow: {
    fontSize: 10,
    letterSpacing: 1.2,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.76)',
    marginBottom: 4,
  },

  heroTitle: {
    color: '#FFFFFF',
    fontSize: 23,
    fontWeight: '800',
  },

  heroTip: {
    color: '#FFFFFF',
    fontSize: 15,
    lineHeight: 23,
    marginBottom: 18,
  },

  livePill: {
    backgroundColor:
      'rgba(255,255,255,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },

  livePillText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },

  heroFocusRow: {
    flexDirection: 'row',
    backgroundColor:
      'rgba(255,255,255,0.12)',
    borderRadius: 18,
    padding: 14,
  },

  heroFocusItem: {
    flex: 1,
  },

  heroFocusLabel: {
    fontSize: 9,
    color:
      'rgba(255,255,255,0.72)',
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 5,
  },

  heroFocusValue: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
    textTransform: 'capitalize',
  },

  heroDivider: {
    width: 1,
    marginHorizontal: 12,
    backgroundColor:
      'rgba(255,255,255,0.22)',
  },


  card: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
    elevation: 1,
  },

  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent:
      'space-between',
    marginBottom: 14,
    gap: 10,
  },

  cardTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1C1C1E',
  },

  cardSubtitle: {
    marginTop: 3,
    fontSize: 12,
    lineHeight: 17,
    color: '#858585',
  },


  aiBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#F1ECFF',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
  },

  aiBadgeText: {
    color: '#6E56CF',
    fontWeight: '700',
    fontSize: 9,
  },


  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: '#F0F2F1',
  },

  previewIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  previewEmoji: {
    fontSize: 19,
  },

  previewLabel: {
    color: '#858585',
    fontSize: 10,
    marginBottom: 2,
    fontWeight: '700',
    textTransform: 'uppercase',
  },

  previewValue: {
    color: '#242424',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },


  setupCard: {
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },

  setupIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: '#FFF7E6',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  setupEmoji: {
    fontSize: 22,
  },

  setupTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1C1C1E',
    marginBottom: 3,
  },

  setupText: {
    fontSize: 12,
    color: '#858585',
    lineHeight: 17,
  },

  setupArrow: {
    fontSize: 26,
    color: '#00A77B',
    marginLeft: 8,
  },


  weightNumbersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent:
      'space-between',
    marginBottom: 16,
  },

  weightNumberBlock: {
    alignItems: 'center',
  },

  weightNumber: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1C1C1E',
  },

  smallLabel: {
    color: '#979797',
    fontSize: 10,
    marginTop: 3,
  },

  weightArrow: {
    color: '#B3B3B3',
    fontSize: 20,
  },

  bigPercent: {
    color: '#00A77B',
    fontWeight: '900',
    fontSize: 25,
  },


  progressTrack: {
    height: 8,
    borderRadius: 8,
    backgroundColor: '#E9ECEB',
    overflow: 'hidden',
  },

  progressFill: {
    height: 8,
    borderRadius: 8,
    backgroundColor: '#00A77B',
  },

  supportText: {
    color: '#777777',
    fontSize: 12,
    marginTop: 9,
  },


  checkInCard: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#00A77B',
    flexDirection: 'row',
    alignItems: 'center',
  },

  checkInIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  checkInEmoji: {
    fontSize: 24,
  },

  checkInTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1C1C1E',
  },

  checkInSubtitle: {
    marginTop: 3,
    fontSize: 11,
    color: '#858585',
    lineHeight: 16,
  },

  checkInArrow: {
    fontSize: 28,
    color: '#00A77B',
    marginLeft: 8,
  },


  threeMetrics: {
    flexDirection: 'row',
    gap: 8,
  },

  metricCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#F8FAF9',
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 8,
    alignItems: 'center',
  },

  metricCardAccent: {
    backgroundColor: '#E5F8F2',
  },

  metricEmoji: {
    fontSize: 20,
    marginBottom: 5,
  },

  metricValue: {
    fontSize: 15,
    fontWeight: '900',
    color: '#1C1C1E',
    textAlign: 'center',
  },

  metricLabel: {
    color: '#858585',
    fontSize: 9,
    marginTop: 3,
    textAlign: 'center',
  },


  insightBox: {
    marginTop: 14,
    borderRadius: 16,
    padding: 13,
    backgroundColor: '#E5F8F2',
  },

  insightTitle: {
    fontWeight: '800',
    color: '#087E60',
    fontSize: 12,
  },

  insightText: {
    marginTop: 4,
    color: '#2F4F46',
    fontSize: 12,
  },

  insightBoxMuted: {
    marginTop: 14,
    borderRadius: 16,
    padding: 13,
    backgroundColor: '#F4F4F4',
  },

  insightTextMuted: {
    color: '#858585',
    fontSize: 11,
    lineHeight: 16,
  },

  riaInsight: {
    marginTop: 12,
    color: '#4E4E4E',
    fontSize: 12,
    lineHeight: 18,
  },


  workoutCard: {
    marginHorizontal: 16,
    marginTop: 14,
    padding: 20,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D8F1E9',
    elevation: 2,
  },

  workoutTop: {
    flexDirection: 'row',
    justifyContent:
      'space-between',
    alignItems: 'flex-start',
  },

  workoutIcon: {
    fontSize: 36,
  },

  workoutTitle: {
    marginTop: 13,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '900',
    color: '#1C1C1E',
  },

  workoutDescription: {
    marginTop: 6,
    color: '#777777',
    fontSize: 13,
    lineHeight: 19,
  },

  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 15,
  },

  chip: {
    backgroundColor: '#E5F8F2',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
  },

  chipText: {
    fontSize: 10,
    color: '#087E60',
    fontWeight: '700',
  },

  workoutSection: {
    marginTop: 17,
  },

  workoutSectionTitle: {
    color: '#1C1C1E',
    fontWeight: '800',
    fontSize: 13,
    marginBottom: 8,
  },

  workoutSectionText: {
    color: '#666666',
    lineHeight: 19,
    fontSize: 12,
  },

  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 9,
  },

  exerciseNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#00A77B',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    marginTop: 1,
  },

  exerciseNumberText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 10,
  },

  exerciseText: {
    flex: 1,
    color: '#4B4B4B',
    fontSize: 12,
    lineHeight: 18,
  },

  expandButton: {
    alignSelf: 'flex-start',
    marginTop: 3,
    paddingVertical: 5,
  },

  expandButtonText: {
    color: '#00A77B',
    fontSize: 11,
    fontWeight: '800',
  },

  aiReasonBox: {
    marginTop: 16,
    borderRadius: 16,
    backgroundColor: '#F1ECFF',
    padding: 13,
  },

  aiReasonTitle: {
    color: '#6E56CF',
    fontWeight: '800',
    fontSize: 12,
  },

  aiReasonText: {
    color: '#5C526F',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 4,
  },


  primaryButton: {
    marginTop: 16,
    backgroundColor: '#00A77B',
    minHeight: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },

  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },

  secondaryButton: {
    backgroundColor: '#E5F8F2',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },

  secondaryButtonText: {
    color: '#087E60',
    fontSize: 11,
    fontWeight: '800',
  },


  featuredMeal: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  featuredMealIcon: {
    width: 55,
    height: 55,
    borderRadius: 18,
    backgroundColor: '#FFF7E6',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  featuredMealEmoji: {
    fontSize: 29,
  },

  featuredMealTitle: {
    fontSize: 17,
    color: '#1C1C1E',
    fontWeight: '900',
  },

  featuredMealDescription: {
    color: '#777777',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },

  mealReasonBox: {
    marginTop: 14,
    borderRadius: 16,
    padding: 13,
    backgroundColor: '#E5F8F2',
  },

  mealReasonTitle: {
    fontSize: 11,
    color: '#087E60',
    fontWeight: '800',
  },

  mealReasonText: {
    marginTop: 4,
    fontSize: 11,
    color: '#41675C',
    lineHeight: 17,
  },

  secondaryTitle: {
    marginTop: 15,
    marginBottom: 9,
    fontSize: 12,
    color: '#777777',
    fontWeight: '800',
  },

  otherMealsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },

  otherMealChip: {
    borderRadius: 14,
    paddingVertical: 7,
    paddingHorizontal: 10,
    backgroundColor: '#F2F4F3',
  },

  otherMealText: {
    color: '#555555',
    fontSize: 10,
    fontWeight: '700',
  },


  weeklyCard: {
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 22,
    padding: 18,
    backgroundColor: '#F4F0FF',
  },

  weeklyStatsRow: {
    flexDirection: 'row',
    gap: 8,
  },

  weeklyStat: {
    flex: 1,
    minWidth: 0,
    borderRadius: 15,
    paddingVertical: 12,
    paddingHorizontal: 8,
    backgroundColor:
      'rgba(255,255,255,0.70)',
    alignItems: 'center',
  },

  weeklyStatValue: {
    color: '#5E4AB2',
    fontSize: 15,
    fontWeight: '900',
  },

  weeklyStatLabel: {
    color: '#80749E',
    fontSize: 8,
    textAlign: 'center',
    marginTop: 3,
  },

  weeklyInsightBox: {
    marginTop: 12,
    padding: 13,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },

  weeklyInsightTitle: {
    fontSize: 11,
    color: '#6E56CF',
    fontWeight: '800',
  },

  weeklyInsightText: {
    marginTop: 5,
    fontSize: 12,
    lineHeight: 19,
    color: '#5C526F',
  },


  loyaltyCard: {
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 22,
    padding: 18,
    backgroundColor: '#FFFFFF',
  },

  loyaltyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent:
      'space-between',
    marginBottom: 14,
  },

  loyaltyLevel: {
    color: '#858585',
    fontSize: 12,
    textTransform: 'capitalize',
  },

  loyaltyPoints: {
    color: '#00A77B',
    fontSize: 30,
    fontWeight: '900',
    marginTop: 3,
  },


  sectionHeader: {
    marginTop: 22,
    marginBottom: 10,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent:
      'space-between',
    gap: 12,
  },

  sectionTitle: {
    color: '#1C1C1E',
    fontSize: 19,
    fontWeight: '900',
  },

  sectionSubtitle: {
    color: '#858585',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },

  seeAll: {
    color: '#00A77B',
    fontSize: 12,
    fontWeight: '800',
  },


  productsRow: {
    paddingHorizontal: 16,
    gap: 11,
    paddingBottom: 4,
  },

  productCard: {
    width: 178,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    padding: 15,
  },

  productTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent:
      'space-between',
    gap: 8,
  },

  productEmojiCircle: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  productEmoji: {
    fontSize: 29,
  },

  productName: {
    color: '#1C1C1E',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '900',
    marginTop: 12,
    minHeight: 36,
  },

  productPrice: {
    color: '#00A77B',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 7,
  },

  categoryPill: {
    marginTop: 8,
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: '#F2F4F3',
  },

  categoryPillText: {
    color: '#727272',
    fontSize: 9,
    fontWeight: '700',
    maxWidth: 135,
  },

  productRewardBox: {
    marginTop: 10,
    borderRadius: 13,
    backgroundColor: '#FFF7E6',
    padding: 9,
  },

  productRewardTitle: {
    color: '#9C6910',
    fontSize: 10,
    fontWeight: '900',
  },

  productRewardText: {
    color: '#9A8259',
    fontSize: 8,
    lineHeight: 12,
    marginTop: 3,
  },

  emptyCard: {
    marginHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
  },

  emptyEmoji: {
    fontSize: 30,
  },

  emptyTitle: {
    marginTop: 8,
    fontWeight: '900',
    color: '#1C1C1E',
  },

  emptyText: {
    color: '#858585',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: 4,
  },


  safetyCard: {
    marginHorizontal: 16,
    marginTop: 14,
    padding: 15,
    borderRadius: 20,
    backgroundColor: '#FFF7E6',
    flexDirection: 'row',
    alignItems: 'center',
  },

  safetyIcon: {
    width: 43,
    height: 43,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  safetyEmoji: {
    fontSize: 21,
  },

  safetyTitle: {
    color: '#5F4B27',
    fontSize: 14,
    fontWeight: '900',
  },

  safetyText: {
    color: '#9A8259',
    fontSize: 10,
    marginTop: 3,
  },


  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    paddingHorizontal: 16,
  },

  dashboardToggle: {
    marginHorizontal: 16,
    marginTop: 11,
    borderRadius: 18,
    minHeight: 50,
    paddingHorizontal: 16,
    backgroundColor: '#1C1C1E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent:
      'space-between',
  },

  dashboardToggleText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },

  dashboardToggleArrow: {
    color: '#FFFFFF',
    fontSize: 18,
  },

  graphsContainer: {
    marginTop: 2,
  },

  graphCard: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    padding: 16,
  },

  graphHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent:
      'space-between',
    marginBottom: 12,
  },

  graphTitle: {
    color: '#1C1C1E',
    fontSize: 14,
    fontWeight: '900',
  },

  graphSubtitle: {
    color: '#999999',
    fontSize: 10,
  },

  chartContainer: {
    minHeight: 105,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent:
      'space-around',
  },

  chartColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },

  chartValue: {
    color: '#888888',
    fontSize: 8,
    marginBottom: 4,
  },

  chartBar: {
    width: 17,
    borderRadius: 6,
    backgroundColor: '#00A77B',
  },

  chartDay: {
    color: '#AAAAAA',
    fontSize: 9,
    marginTop: 5,
  },

  emptyChart: {
    minHeight: 90,
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyChartEmoji: {
    fontSize: 25,
  },

  emptyChartText: {
    color: '#999999',
    fontSize: 11,
    marginTop: 5,
  },


  quickActions: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },

  quickAction: {
    width: '31.5%',
    minHeight: 92,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },

  quickActionEmoji: {
    fontSize: 24,
    marginBottom: 8,
  },

  quickActionLabel: {
    color: '#444444',
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
  },


  achievementsRow: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    gap: 9,
  },

  achievementCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 112,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  achievementEmoji: {
    fontSize: 27,
  },

  achievementTitle: {
    color: '#1C1C1E',
    fontSize: 11,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 7,
  },

  achievementSubtitle: {
    color: '#939393',
    fontSize: 8,
    textAlign: 'center',
    marginTop: 3,
  },


  profileRow: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    gap: 9,
  },


  floatingChat: {
    position: 'absolute',
    right: 18,
    bottom: 22,
    backgroundColor: '#00A77B',
    borderRadius: 28,
    paddingVertical: 14,
    paddingHorizontal: 19,
    elevation: 6,
  },

  floatingChatText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 13,
  },


  modalOverlay: {
    flex: 1,
    backgroundColor:
      'rgba(0,0,0,0.42)',
    justifyContent: 'flex-end',
  },

  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 21,
    paddingBottom: 28,
    maxHeight: '90%',
  },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent:
      'space-between',
    gap: 14,
    marginBottom: 18,
  },

  modalTitle: {
    color: '#1C1C1E',
    fontSize: 20,
    fontWeight: '900',
  },

  modalSubtitle: {
    color: '#858585',
    fontSize: 11,
    marginTop: 4,
  },

  modalClose: {
    color: '#858585',
    fontSize: 19,
    paddingHorizontal: 3,
  },

  modalSectionTitle: {
    marginTop: 18,
    marginBottom: 7,
    color: '#1C1C1E',
    fontSize: 14,
    fontWeight: '900',
  },

  modalBodyText: {
    color: '#626262',
    fontSize: 12,
    lineHeight: 19,
  },

  modalBullet: {
    color: '#626262',
    fontSize: 12,
    lineHeight: 20,
  },

  modalRewardBox: {
    marginTop: 18,
    borderRadius: 16,
    backgroundColor: '#FFF7E6',
    padding: 14,
  },

  modalRewardTitle: {
    color: '#9C6910',
    fontWeight: '900',
    fontSize: 13,
  },

  modalRewardText: {
    color: '#9A8259',
    fontSize: 11,
    marginTop: 4,
  },


  inputLabel: {
    marginTop: 13,
    marginBottom: 7,
    color: '#444444',
    fontSize: 12,
    fontWeight: '800',
  },

  input: {
    borderWidth: 1,
    borderColor: '#E5E7E6',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#1C1C1E',
    fontSize: 14,
  },

  multilineInput: {
    minHeight: 92,
    textAlignVertical: 'top',
  },

  feelingRow: {
    flexDirection: 'row',
    justifyContent:
      'space-between',
    marginTop: 4,
  },

  feelingButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1.5,
    borderColor: '#E6E8E7',
    alignItems: 'center',
    justifyContent: 'center',
  },

  feelingButtonActive: {
    backgroundColor: '#E5F8F2',
    borderColor: '#00A77B',
  },

  feelingEmoji: {
    fontSize: 23,
  },


  warningRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 16,
    padding: 13,
    backgroundColor: '#FFF7E6',
    marginBottom: 9,
  },

  warningNumber: {
    width: 25,
    height: 25,
    borderRadius: 13,
    backgroundColor: '#F0B54A',
    color: '#FFFFFF',
    textAlign: 'center',
    lineHeight: 25,
    fontSize: 10,
    fontWeight: '900',
    marginRight: 10,
  },

  warningText: {
    flex: 1,
    color: '#6E5A35',
    fontSize: 11,
    lineHeight: 18,
  },


  workoutEyebrow: {
    color: '#8A75D3',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginTop: 10,
  },

  workoutMainEmojiBox: {
    width: 58,
    height: 58,
    borderRadius: 20,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  workoutPhaseCard: {
    marginTop: 15,
    padding: 15,
    borderRadius: 18,
    backgroundColor: '#F8FAF9',
    borderWidth: 1,
    borderColor: '#EDF1EF',
  },

  workoutPhaseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },

  workoutPhaseIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  workoutPhaseEmoji: {
    fontSize: 20,
  },

  workoutPhaseNumber: {
    color: '#00A77B',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.8,
  },

  workoutPhaseTitle: {
    color: '#1C1C1E',
    fontSize: 15,
    fontWeight: '900',
    marginTop: 2,
  },

  workoutPhaseText: {
    color: '#626262',
    fontSize: 12,
    lineHeight: 19,
  },

  exerciseCountBadge: {
    backgroundColor: '#E5F8F2',
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },

  exerciseCountText: {
    color: '#087E60',
    fontSize: 8,
    fontWeight: '800',
  },

  exerciseDetailedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#EAEEEC',
  },

  exerciseTextContainer: {
    flex: 1,
    marginRight: 8,
  },

  exerciseDoneIcon: {
    color: '#A6A6A6',
    fontSize: 21,
  },

  aiReasonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  aiReasonEmoji: {
    fontSize: 17,
    marginRight: 7,
  },

  mealPlanCard: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    elevation: 1,
  },

  mealPlanSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    borderRadius: 17,
    backgroundColor: '#F1ECFF',
    marginBottom: 13,
  },

  mealPlanSummaryIcon: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  mealPlanSummaryEmoji: {
    fontSize: 21,
  },

  mealPlanSummaryTitle: {
    color: '#5E4AB2',
    fontSize: 12,
    fontWeight: '900',
  },

  mealPlanSummaryText: {
    color: '#80749E',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 3,
  },

  fullMealCard: {
    marginTop: 11,
    borderRadius: 19,
    padding: 15,
    backgroundColor: '#F8FAF9',
    borderWidth: 1,
    borderColor: '#EDF1EF',
  },

  fullMealTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  mealNumberCircle: {
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: '#00A77B',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  mealNumberText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },

  mealTypeLabel: {
    color: '#00A77B',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.8,
  },

  fullMealTitle: {
    color: '#1C1C1E',
    fontSize: 15,
    fontWeight: '900',
    marginTop: 3,
  },

  mealAiPill: {
    backgroundColor: '#F1ECFF',
    borderRadius: 18,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginLeft: 7,
  },

  mealAiPillText: {
    color: '#6E56CF',
    fontSize: 8,
    fontWeight: '800',
  },

  mealRecommendationBox: {
    marginTop: 13,
  },

  mealRecommendationLabel: {
    color: '#4B4B4B',
    fontSize: 11,
    fontWeight: '900',
    marginBottom: 5,
  },

  mealRecommendationText: {
    color: '#666666',
    fontSize: 12,
    lineHeight: 19,
  },

  mealsExpandButton: {
    minHeight: 46,
    borderRadius: 15,
    marginTop: 14,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  mealsExpandButtonText: {
    color: '#087E60',
    fontWeight: '900',
    fontSize: 11,
  },

  loyaltyCoachLabel: {
    color: '#6E56CF',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginBottom: 5,
  },

  loyaltyProgressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  loyaltyProgressPercent: {
    color: '#00A77B',
    fontSize: 12,
    fontWeight: '900',
    marginTop: 9,
  },

  loyaltyMessageBox: {
    marginTop: 14,
    borderRadius: 17,
    padding: 14,
    backgroundColor: '#F1ECFF',
  },

  loyaltyMessageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  loyaltyMessageEmoji: {
    fontSize: 18,
    marginRight: 8,
  },

  loyaltyMessageTitle: {
    color: '#6E56CF',
    fontSize: 12,
    fontWeight: '900',
  },

  loyaltyMessageText: {
    color: '#5C526F',
    fontSize: 11,
    lineHeight: 18,
    marginTop: 7,
  },

  earningOpportunities: {
    marginTop: 15,
  },

  earningTitle: {
    color: '#1C1C1E',
    fontSize: 12,
    fontWeight: '900',
    marginBottom: 9,
  },

  earningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#EDF0EF',
  },

  earningIconBox: {
    width: 37,
    height: 37,
    borderRadius: 13,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },

  earningEmoji: {
    fontSize: 18,
  },

  earningAction: {
    color: '#363636',
    fontSize: 11,
    fontWeight: '800',
  },

  earningDescription: {
    color: '#909090',
    fontSize: 9,
    marginTop: 3,
  },

  earningPoints: {
    color: '#00A77B',
    fontSize: 11,
    fontWeight: '900',
    marginLeft: 8,
  },

  productRewardMessage: {
    color: '#8A744C',
    fontSize: 9,
    lineHeight: 13,
    marginTop: 4,
  },
  actionsCard: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
    elevation: 1,
  },

  actionItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#EDF1EF',
  },

  actionNumber: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  actionNumberText: {
    color: '#00A77B',
    fontSize: 11,
    fontWeight: '900',
  },

  actionText: {
    color: '#1C1C1E',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '800',
  },

  actionReason: {
    color: '#777777',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 4,
  },
  weightGoalQuickAction: {
    backgroundColor: '#E5F8F2',
    borderWidth: 1,
    borderColor: '#BCEBDD',
  },

  quickActionProgress: {
    color: '#00A77B',
    fontSize: 10,
    fontWeight: '900',
    marginTop: 5,
    textAlign: 'center',
  },

  quickActionRemaining: {
    color: '#858585',
    fontSize: 8,
    marginTop: 4,
    textAlign: 'center',
  },

  quickProgressTrack: {
    width: '90%',
    height: 5,
    borderRadius: 5,
    backgroundColor: '#DDE7E3',
    overflow: 'hidden',
    marginTop: 6,
  },

  quickProgressFill: {
    height: 5,
    borderRadius: 5,
    backgroundColor: '#00A77B',
  },
});
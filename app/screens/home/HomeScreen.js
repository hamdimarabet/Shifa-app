import { useEffect, useMemo, useRef, useState } from 'react';


import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';

import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../context/LanguageContext';
import { Ionicons } from '@expo/vector-icons';
import DailyQuiz from '../../components/DailyQuiz';
import { stripEmoji } from '../../lib/text';
import {
  addLoyaltyPoints,
  CHECKIN_POINTS,
  ORDER_POINTS_PER_ITEM,
  getLevelProgress,
} from '../../lib/loyalty';
import { syncBadges, announceNewBadges } from '../../lib/badges';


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




/* Mood options for the check-in. The key is what is sent to the API. */
const MOODS = ['low', 'meh', 'okay', 'good', 'great'];

/* Width of one card in the Picked for you carousel. */
const PRODUCT_CARD_WIDTH = 180;

const WEEK_DAYS = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
];
function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function formatLabel(value, t) {
  if (!value) {
    return '—';
  }

  /*
   * Goal and focus keys come from the backend in snake_case.
   * Look them up in the translations; if a key has no entry,
   * fall back to a readable version of the raw value.
   */
  const translated = t ? t(`labels.${value}`) : null;
  if (translated && translated !== `labels.${value}`) {
    return translated;
  }

  return String(value).replace(/_/g, ' ');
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

  // No thousands separator: with some phone locales "1.200" reads as 1.2.
  return String(Math.round(Number(value)));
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


/* Fades and lifts a block into place, staggered by index. */
function Reveal({ index = 0, children, style }) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 420,
      delay: Math.min(index, 10) * 70,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [progress, index]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [18, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}


/* Pressable that shrinks slightly while pressed. */
function PressScale({ style, wrapperStyle, children, onPress, disabled }) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = value =>
    Animated.spring(scale, {
      toValue: value,
      speed: 40,
      bounciness: 6,
      useNativeDriver: true,
    }).start();

  return (
    <Pressable
      style={wrapperStyle}
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => animateTo(0.96)}
      onPressOut={() => animateTo(1)}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}


/* Rounded tinted square holding an icon. */
function IconBubble({
  name,
  color = '#087E60',
  tint = '#E5F8F2',
  size = 44,
  iconSize = 22,
}) {
  return (
    <View
      style={[
        styles.iconBubble,
        {
          width: size,
          height: size,
          borderRadius: size * 0.32,
          backgroundColor: tint,
        },
      ]}
    >
      <Ionicons name={name} size={iconSize} color={color} />
    </View>
  );
}


/* Breathing dot used on the "live" pill. */
function PulseDot() {
  const pulse = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 800, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return <Animated.View style={[styles.liveDot, { opacity: pulse }]} />;
}


/* Grey placeholder that pulses while content loads. */
function Skeleton({ height = 14, width = '100%', style }) {
  const pulse = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.5, duration: 650, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[styles.skeleton, { height, width, opacity: pulse }, style]}
    />
  );
}


/* Progress bar that grows to its value. */
function ProgressBar({ percent }) {
  const width = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(width, {
      toValue: clampPercent(percent),
      duration: 900,
      delay: 250,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [width, percent]);

  return (
    <View style={styles.progressTrackLarge}>
      <Animated.View
        style={[
          styles.progressFillLarge,
          {
            width: width.interpolate({
              inputRange: [0, 100],
              outputRange: ['0%', '100%'],
            }),
          },
        ]}
      />
    </View>
  );
}


function AiBadge({
  text = 'Personalized by Shifa',
}) {
  return (
    <View style={styles.aiBadge}>
      <Text style={styles.aiBadgeText}>
        {text}
      </Text>
    </View>
  );
}


function MetricCard({
  icon,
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
      {icon ? (
        <View style={styles.metricIcon}>
          <Ionicons name={icon} size={16} color="#087E60" />
        </View>
      ) : null}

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
  const { t } = useLanguage();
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
        <Text style={styles.emptyChartText}>
          {t('home.notEnoughData')}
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
  const { t, isRTL, language } = useLanguage();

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

  const [recLoading, setRecLoading] =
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
    mealsExpanded,
    setMealsExpanded,
  ] = useState(false);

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
  const [dailySummary, setDailySummary] =
    useState(null);
  const [savingCheckin, setSavingCheckin] =
    useState(false);
  const [aiTip, setAiTip] =
    useState('');




  useEffect(() => {
    fetchData();
  }, []);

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
      setLoading(false); // Show home immediately

      fetchRecommendations(user.id, profileData); // background, non-blocking

    } catch (error) {
      console.log('HOME FETCH ERROR:', error);
      setMeals(FALLBACK_MEALS);
      setAiTip(t('home.defaultTip'));
    } finally {
      setRecLoading(false);
    }
  };


  const fetchRecommendations = async (userId, profileData) => {
    setRecLoading(true);
    try {
      // =========================
      // RECOMMENDATION AGENT
      // =========================
      try {
        console.log('APP PROFILE LANGUAGE:', profileData?.language);
        console.log('APP IS RTL:', isRTL);
        const recommendationResponse = await fetch(`${API_URL}/recommend`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: userId,
            age: Number(profileData?.age) || 0,
            weight: Number(profileData?.weight) || 0,
            height: Number(profileData?.height) || 0,
            sex: profileData?.sex || '',
            goals: normalizeGoals(profileData?.goals),
            medical_conditions: profileData?.medical_conditions || [],
            language: profileData?.language || 'ar',
            activity_info: profileData?.activity_level || '',
          }),
        });

        const rawRecommendation = await recommendationResponse.text();
        if (!recommendationResponse.ok) {
          throw new Error(`Recommend API failed (${recommendationResponse.status}): ${rawRecommendation}`);
        }

        const recommendationData = JSON.parse(rawRecommendation);

        /*
         * The store reads price, currency and image from the products
         * table. Use the same row here so Home and Store always match;
         * the AI response only decides which product to show.
         */
        const { data: dbProducts } = await supabase
          .from('products')
          .select('id, name, image_url, price, old_price, currency, benefits_ar, benefits_fr, benefits_en');

        const findDbProduct = (productName) => {
          if (!dbProducts || !productName) return null;
          const wanted = productName.trim().toLowerCase();
          return (
            dbProducts.find(p => p.name?.trim().toLowerCase() === wanted) ||
            dbProducts.find(p => {
              const name = p.name?.trim().toLowerCase();
              return name && (name.includes(wanted) || wanted.includes(name));
            }) ||
            null
          );
        };

        const mappedProducts = (recommendationData.recommended_products || []).map((product, index) => {
          const aiName = stripEmoji(product.product || product.name) || t('home.recommendedProduct');
          const dbProduct = findDbProduct(aiName);
          return {
            id: dbProduct?.id || `${aiName}-${index}`,
            name: dbProduct?.name || aiName,
            image_url: dbProduct?.image_url || product.image_url || null,
            // Only the store's price is shown; no store row means no price.
            price: dbProduct?.price ?? null,
            old_price: dbProduct?.old_price ?? null,
            currency: dbProduct?.currency || 'TND',
            reason: stripEmoji(product.reason || ''),
            benefits: (product.benefits || []).map(stripEmoji).filter(Boolean),
            // Translated benefits from the products table, picked by the app
            // language when shown (the AI list is the fallback).
            benefitsByLang: {
              ar: dbProduct?.benefits_ar,
              fr: dbProduct?.benefits_fr,
              en: dbProduct?.benefits_en,
            },
          };
        });

        setProducts(mappedProducts);
        setMeals(recommendationData.meal_recommendations?.length ? recommendationData.meal_recommendations : FALLBACK_MEALS);
        setExercises(recommendationData.exercise_recommendations || []);
        setWarnings(recommendationData.warnings || []);
        setPriorityFocus(recommendationData.priority_focus || '');
        setProfileSummary(recommendationData.profile_summary || null);
        setAiTip(stripEmoji(recommendationData.motivation_message || recommendationData.behavioral_insight || '') || t('home.defaultTip'));
      } catch (recommendationError) {
        console.log('RECOMMEND ERROR:', recommendationError);
        setProducts([]);
        setMeals(FALLBACK_MEALS);
        setExercises([]);
        setWarnings([]);
        setAiTip(t('home.planUnavailable'));
      }

      // =========================
      // DASHBOARD
      // =========================
      try {
        const dashboardResponse = await fetch(`${API_URL}/dashboard/${userId}`);
        const rawDashboard = await dashboardResponse.text();
        if (!dashboardResponse.ok) {
          throw new Error(`Dashboard API failed (${dashboardResponse.status}): ${rawDashboard}`);
        }
        const dashboardData = JSON.parse(rawDashboard);
        setDashboard(dashboardData);
        checkBadges(dashboardData);
      } catch (dashboardError) {
        console.log('DASHBOARD ERROR:', dashboardError);
        setDashboard(null);
      }
    } finally {
      setRecLoading(false);
    }
  };


  /*
   * After a check-in only the points and the dashboard change. Refresh
   * those in the background instead of fetchData(), which shows the
   * loading screen again and re-runs the slow /recommend AI call.
   */
  // Check-in badges need the check-in dates from the dashboard graph.
  const checkBadges = async (dashboardData) => {
    const checkinDates = (dashboardData?.graphs?.checkins || [])
      .filter((row) => row?.date && (row.checkin_count ?? 1) > 0)
      .map((row) => row.date);
    const { newBadges } = await syncBadges({ checkinDates });
    announceNewBadges(newBadges, language);
  };

  const refreshAfterCheckin = async (userId) => {
    try {
      const [{ data: loyaltyData }, dashboardResponse] = await Promise.all([
        supabase.from('loyalty').select('*').eq('id', userId).single(),
        fetch(`${API_URL}/dashboard/${userId}`),
      ]);
      if (loyaltyData) setLoyalty(loyaltyData);
      if (dashboardResponse.ok) {
        const dashboardData = await dashboardResponse.json();
        setDashboard(dashboardData);
        checkBadges(dashboardData);
      }
    } catch (refreshError) {
      console.log('CHECK-IN REFRESH ERROR:', refreshError);
    }
  };

  /* Product benefits in the app language, else the AI's list. */
  const productBenefits = (product) => {
    const translated = product?.benefitsByLang?.[language];
    const list = Array.isArray(translated) && translated.length
      ? translated
      : product?.benefits || [];
    return list.map(stripEmoji).filter(Boolean);
  };

  const submitCheckIn = async () => {
    if (savingCheckin) {
      return;
    }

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

    setSavingCheckin(true);

    try {
      // getSession reads the stored session; getUser makes a network call.
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;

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
      setDailySummary(checkinData.daily_summary || null);

      setCheckInVisible(false);

      setCheckIn({
        ate: '',
        feeling: '',
        exercise: '',
      });

      const currentCheckin =
        checkinData.current_checkin ||
        {};

      let message = t('home.checkinReady');

      if (checkinData.first_checkin_today === true) {
        message += `\n${t('home.loyaltyPointsPlus', { points: CHECKIN_POINTS })}`;
      }

      if (
        currentCheckin.product_hint
      ) {
        message +=
          `\n\n${t('home.shifaSuggests')} ` +
          stripEmoji(currentCheckin.product_hint);
      }

      if (
        currentCheckin
          .energy_estimation
          ?.insight_message
      ) {
        message +=
          '\n\n' +
          stripEmoji(
            currentCheckin
              .energy_estimation
              .insight_message
          );
      }

      Alert.alert(
        t('home.checkinSaved'),
        message
      );

      // Background, non-blocking: award first, then reload points and dashboard.
      (async () => {
        // The backend says whether this is the day's first check-in.
        if (checkinData.first_checkin_today === true) {
          await addLoyaltyPoints(user.id, CHECKIN_POINTS);
        }
        await refreshAfterCheckin(user.id);
      })();
    } catch (error) {
      console.log(
        'CHECK-IN ERROR:',
        error
      );

      Alert.alert(
        t('common.error'),
        t('common.tryAgain')
      );
    } finally {
      setSavingCheckin(false);
    }
  };


  // =========================
  // DATA PREPARATION
  // =========================

  /*
   * Derived during render, not stored in state: the language context
   * loads asynchronously, so a greeting captured on mount would keep
   * the previous language.
   */
  const hour = new Date().getHours();
  const textDirection = {
    textAlign: isRTL ? 'right' : 'left',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  };

  const greeting =
    hour < 12
      ? t('home.goodMorning')
      : hour < 17
        ? t('home.goodAfternoon')
        : t('home.goodEvening');

  const mainGoal =
    normalizeGoals(
      profile?.goals
    )[0] || null;

  const workout =
    exercises[0] || null;

  const workoutExercises = Array.isArray(workout?.main_workout)
    ? workout.main_workout
    : [];

  const namesOf = media =>
    (Array.isArray(media) ? media : [])
      .map(item => stripEmoji(item?.exercise_name))
      .filter(Boolean)
      .join(' · ');

  const workoutSteps = workout
    ? [
        workout.warmup || workout.warmup_media?.length
          ? {
              key: 'warmup',
              label: t('home.warmup'),
              text: namesOf(workout.warmup_media) || stripEmoji(workout.warmup),
            }
          : null,
        ...workoutExercises.map((item, index) => ({
          key: `main-${index}`,
          main: true,
          text: stripEmoji(item),
        })),
        workout.cooldown || workout.cooldown_media?.length
          ? {
              key: 'cooldown',
              label: t('home.cooldown'),
              text: namesOf(workout.cooldown_media) || stripEmoji(workout.cooldown),
            }
          : null,
      ].filter(step => step && step.text)
    : [];

  const weightTrendIcon =
    weightTrend === 'possible loss'
      ? 'trending-down-outline'
      : weightTrend === 'possible gain'
        ? 'trending-up-outline'
        : 'remove-outline';

  // The hero shows "today's focus" only when it says something new.
  const goalText = formatLabel(mainGoal, t);
  const focusText = stripEmoji(formatLabel(priorityFocus, t));
  const showFocus =
    Boolean(priorityFocus) &&
    focusText.trim().toLowerCase() !== String(goalText).trim().toLowerCase();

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
  /*
   * Points and levels come only from the app's loyalty row; the backend
   * has no loyalty logic.
   */
  const points = loyalty?.points ?? 0;
  const loyaltyProgress = loyalty ? getLevelProgress(points) : null;
  const weeklyMetrics =
    dashboard?.weekly_metrics;


  const graphs =
    dashboard?.graphs || {};


  const today = getLocalDateKey();

  const todayCalories =
    (graphs.calories || []).find(
      item =>
        typeof item?.date === 'string' &&
        item.date.slice(0, 10) === today
    ) || null;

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
    dailySummary?.calories_in ??
    todayCalories?.calories_in ??
    0;

  const caloriesBurned =
    dailySummary?.total_calories_burned ??
    todayCalories?.calories_burned ??
    0;

  const netCalories =
    dailySummary?.net_calories ??
    todayCalories?.net_calories ??
    caloriesIn - caloriesBurned;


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
          title: `7 ${t('home.activeDays')}`,
          subtitle: t('home.achWeekly'),
        });
      }

      if (
        consistency !== null &&
        consistency !== undefined &&
        consistency >= 80
      ) {
        achievements.push({
          title: t('home.achConsistency'),
          subtitle: `${Math.round(consistency)}%`,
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
          title: `${loyaltyProgress.current_level}`,
          subtitle: t('home.achLoyalty'),
        });
      }

      if (
        hasWeightGoal &&
        weightGoal
          .progress_percent >= 50
      ) {
        achievements.push({
          title: `${Math.round(weightGoal.progress_percent)}%`,
          subtitle: t('home.achWeightGoal'),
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

        <Reveal index={0}>
          <View style={[styles.header, isRTL && styles.rowReverse]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.greeting, textDirection]}>
                {greeting}
              </Text>

              <Text style={[styles.userName, textDirection]} numberOfLines={1}>
                {profile?.name || t('home.welcome')}
              </Text>
            </View>

            <PressScale
              style={styles.pointsPill}
              onPress={() => navigation.navigate('Rewards')}
            >
              <Ionicons name="star" size={14} color="#F0B54A" />
              <Text style={styles.pointsPillText}>
                {compactNumber(points)}
              </Text>
            </PressScale>

            <PressScale
              style={styles.headerIconButton}
              onPress={() => navigation.navigate('Chat')}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={20} color="#087E60" />
            </PressScale>
          </View>
        </Reveal>


        {/* HERO */}

        <Reveal index={1}>
          <View style={styles.heroCard}>
            <View style={styles.heroBlobLarge} />
            <View style={styles.heroBlobSmall} />

            <View style={styles.heroHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroEyebrow}>
                  {t('home.dailyBrief')}
                </Text>

                <Text style={styles.heroTitle}>
                  {t('home.todayWithShifa')}
                </Text>
              </View>

            </View>

            {recLoading && !aiTip ? (
              <View style={{ marginBottom: 16 }}>
                <Skeleton height={14} style={styles.heroSkeleton} />
                <Skeleton height={14} width="70%" style={[styles.heroSkeleton, { marginTop: 8 }]} />
              </View>
            ) : (
              <Text style={styles.heroTip}>
                {stripEmoji(aiTip)}
              </Text>
            )}

            <View style={styles.heroFocusRow}>
              <View style={styles.heroFocusItem}>
                <View style={styles.heroFocusLabelRow}>
                  <Ionicons name="flag-outline" size={12} color="rgba(255,255,255,0.8)" />
                  <Text style={styles.heroFocusLabel}>
                    {t('home.yourGoal')}
                  </Text>
                </View>

                <Text style={styles.heroFocusValue}>
                  {formatLabel(mainGoal, t)}
                </Text>
              </View>

              <View style={styles.heroDivider} />

              {showFocus ? (
                <View style={styles.heroFocusItem}>
                  <View style={styles.heroFocusLabelRow}>
                    <Ionicons name="locate-outline" size={12} color="rgba(255,255,255,0.8)" />
                    <Text style={styles.heroFocusLabel}>
                      {t('home.focusToday')}
                    </Text>
                  </View>

                  <Text style={styles.heroFocusValue}>
                    {focusText}
                  </Text>
                </View>
              ) : (
                <PressScale
                  style={styles.heroFocusItem}
                  onPress={() => navigation.navigate('Rewards')}
                >
                  <View style={styles.heroFocusLabelRow}>
                    <Ionicons name="star-outline" size={12} color="rgba(255,255,255,0.8)" />
                    <Text style={styles.heroFocusLabel}>
                      {t('rewards.yourPoints')}
                    </Text>
                  </View>

                  <Text style={styles.heroFocusValue}>
                    {compactNumber(points)}
                  </Text>
                </PressScale>
              )}
            </View>
          </View>
        </Reveal>


        {/* CHECK-IN */}

        <Reveal index={2}>
          <PressScale
            style={styles.checkInCard}
            onPress={() => setCheckInVisible(true)}
          >
            <IconBubble name="clipboard-outline" />

            <View style={{ flex: 1 }}>
              <Text style={styles.checkInTitle}>
                {t('home.checkinTitle')}
              </Text>

              <Text style={styles.checkInSubtitle}>
                {t('home.checkinSubtitle')}
              </Text>
            </View>

            <Ionicons name="chevron-forward" size={20} color="#00A77B" />
          </PressScale>
        </Reveal>


        {/* DAILY QUIZ */}

        <Reveal index={3} style={{ marginTop: 12 }}>
          <DailyQuiz />
        </Reveal>


        {/* CHECK-IN RESULT */}

        {checkinResult ? (
          <Reveal index={0}>
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>
                    {t('home.todayCheckin')}
                  </Text>

                  <Text style={styles.cardSubtitle}>
                    {t('home.latestAnalysis')}
                  </Text>
                </View>

                <AiBadge text={t('home.analyzedBadge')} />
              </View>

              <View style={styles.threeMetrics}>
                <MetricCard
                  icon="restaurant-outline"
                  value={compactNumber(caloriesIn)}
                  label={t('home.caloriesEaten')}
                />

                <MetricCard
                  icon="flame-outline"
                  value={compactNumber(caloriesBurned)}
                  label={t('home.caloriesBurned')}
                />

                <MetricCard
                  icon="scale-outline"
                  value={compactNumber(netCalories)}
                  label={t('home.calorieBalance')}
                />
              </View>

              {energy.prediction_available && weeklyChange !== null ? (
                <View style={styles.insightBox}>
                  <View style={styles.insightTitleRow}>
                    <Ionicons name={weightTrendIcon} size={16} color="#087E60" />
                    <Text style={styles.insightTitle}>
                      {t('home.estimatedTrend')}
                    </Text>
                  </View>

                  <Text style={styles.insightText}>
                    {formatLabel(weightTrend, t)}
                    {' • '}
                    {weeklyChange} {t('home.kgPerWeek')}
                  </Text>
                </View>
              ) : (
                <View style={styles.insightBoxMuted}>
                  <Text style={styles.insightTextMuted}>
                    {t('home.needMoreData')}
                  </Text>
                </View>
              )}

              {energy.insight_message ? (
                <Text style={styles.riaInsight}>
                  {stripEmoji(energy.insight_message)}
                </Text>
              ) : null}
            </View>
          </Reveal>
        ) : null}


        {/* TODAY'S WORKOUT */}

        <Reveal index={4}>
          {recLoading ? (
            <View style={styles.sectionCard}>
              <View style={styles.cardTopRow}>
                <Skeleton height={44} width={44} style={{ borderRadius: 14 }} />
                <View style={{ flex: 1 }}>
                  <Skeleton height={12} width="35%" />
                  <Skeleton height={18} width="70%" style={{ marginTop: 8 }} />
                </View>
              </View>
              <Skeleton height={48} style={{ marginTop: 16 }} />
              <Skeleton height={48} style={{ marginTop: 8 }} />
            </View>
          ) : workout ? (
            <View style={styles.sectionCard}>
              <View style={styles.cardTopRow}>
                <IconBubble name="barbell-outline" />

                <View style={{ flex: 1 }}>
                  <Text style={styles.sessionEyebrow}>
                    {t('home.todaySession')}
                  </Text>

                  <Text style={styles.sessionTitle} numberOfLines={2}>
                    {stripEmoji(workout.title) || t('home.mainWorkout')}
                  </Text>
                </View>

                <AiBadge text={t('home.coachBadge')} />
              </View>

              {workout.description ? (
                <Text style={styles.workoutIntro} numberOfLines={3}>
                  {stripEmoji(workout.description)}
                </Text>
              ) : null}

              <View style={styles.metaChipRow}>
                {[
                  {
                    icon: 'list-outline',
                    text: workoutExercises.length
                      ? `${workoutExercises.length} ${t('home.exercises')}`
                      : null,
                  },
                  { icon: 'time-outline', text: stripEmoji(workout.duration) },
                  { icon: 'flash-outline', text: stripEmoji(workout.intensity) },
                  { icon: 'calendar-outline', text: stripEmoji(workout.frequency) },
                ]
                  .filter(chip => chip.text)
                  .map(chip => (
                    <View key={chip.icon} style={styles.metaChip}>
                      <Ionicons name={chip.icon} size={13} color="#087E60" />
                      <Text style={styles.metaChipText} numberOfLines={1}>
                        {chip.text}
                      </Text>
                    </View>
                  ))}
              </View>

              <View style={styles.workoutSteps}>
                {workoutSteps.map((step, index) => (
                  <View key={step.key} style={styles.workoutStep}>
                    <View style={styles.workoutStepRail}>
                      <View
                        style={[
                          styles.workoutStepDot,
                          step.main && styles.workoutStepDotMain,
                        ]}
                      >
                        <Text
                          style={[
                            styles.workoutStepDotText,
                            step.main && styles.workoutStepDotTextMain,
                          ]}
                        >
                          {index + 1}
                        </Text>
                      </View>

                      {index < workoutSteps.length - 1 ? (
                        <View style={styles.workoutStepLine} />
                      ) : null}
                    </View>

                    <View style={styles.workoutStepBody}>
                      {step.label ? (
                        <Text style={styles.workoutStepLabel}>
                          {step.label}
                        </Text>
                      ) : null}

                      <Text style={styles.workoutStepText}>
                        {step.text}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>

              {workout.reason ? (
                <View style={styles.reasonBox}>
                  <Text style={styles.reasonTitle}>
                    {t('home.whyWorkout')}
                  </Text>

                  <Text style={styles.reasonText} numberOfLines={3}>
                    {stripEmoji(workout.reason)}
                  </Text>
                </View>
              ) : null}

              <PressScale
                style={styles.workoutStartButton}
                onPress={() => navigation.navigate('Workout', { workout })}
              >
                <Ionicons name="play" size={16} color="#FFFFFF" />
                <Text style={styles.workoutStartText}>
                  {t('home.startWithVideos')}
                </Text>
              </PressScale>
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <IconBubble name="barbell-outline" />

              <Text style={[styles.emptyTitle, { marginTop: 10 }]}>
                {t('home.noWorkout')}
              </Text>

              <Text style={styles.emptyText}>{t('home.noWorkoutDesc')}</Text>
            </View>
          )}
        </Reveal>


        <Reveal index={6}>
        {/* PICKED FOR YOU */}
  
          <View
            style={styles.sectionHeader}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={styles.sectionTitle}
              >
                {t('home.pickedForYou')}
              </Text>
  
              <Text
                style={
                  styles.sectionSubtitle
                }
              >
                {t('home.productsDesc')}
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
  
          {recLoading ? (
            <View style={[styles.emptyCard, { alignItems: 'center', paddingVertical: 28 }]}>
              <ActivityIndicator size="small" color="#1D9E75" />
              <Text style={[styles.emptyText, { marginTop: 12, color: '#1D9E75', fontWeight: '600' }]}>
                {t('home.preparingRecs')}
              </Text>
            </View>
          ) : products.length === 0 ? (
            <View
              style={styles.emptyCard}
            >
              <Text
                style={
                  styles.emptyTitle
                }
              >
                {t('home.noProducts')}
              </Text>
  
              <Text
                style={
                  styles.emptyText
                }
              >
                {t('home.noProductsDesc')}
              </Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              decelerationRate="fast"
              snapToInterval={PRODUCT_CARD_WIDTH + 12}
              contentContainerStyle={styles.pickedRow}
            >
              {products.map((product, index) => (
                <Reveal key={product.id} index={index}>
                  <PressScale
                    style={styles.pickedTile}
                    onPress={() => setSelectedProduct(product)}
                  >
                    <View style={styles.pickedTileImage}>
                      {product.image_url ? (
                        <Image
                          source={{ uri: product.image_url }}
                          style={styles.productImage}
                          resizeMode="cover"
                        />
                      ) : (
                        <Text style={styles.pickedInitial}>
                          {product.name.charAt(0)}
                        </Text>
                      )}

                      {index === 0 ? (
                        <View style={styles.pickedTopBadge}>
                          <Ionicons name="sparkles" size={11} color="#FFFFFF" />
                          <Text style={styles.pickedTopBadgeText}>
                            {t('home.bestMatch')}
                          </Text>
                        </View>
                      ) : null}

                      {product.price !== null && product.old_price ? (
                        <View style={styles.pickedSaleBadge}>
                          <Text style={styles.pickedSaleBadgeText}>
                            {`-${Math.round((1 - Number(product.price) / Number(product.old_price)) * 100)}%`}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <Text style={styles.pickedTileName} numberOfLines={2}>
                      {product.name}
                    </Text>

                    {product.reason ? (
                      <Text style={styles.pickedTileReason} numberOfLines={2}>
                        {product.reason}
                      </Text>
                    ) : null}

                    <View style={styles.pickedTileFooter}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.pickedTilePrice} numberOfLines={1}>
                          {product.price !== null
                            ? `${product.price} ${product.currency}`
                            : t('home.viewProduct')}
                        </Text>

                        {product.price !== null && product.old_price ? (
                          <Text style={styles.pickedOldPrice} numberOfLines={1}>
                            {product.old_price} {product.currency}
                          </Text>
                        ) : null}
                      </View>

                      <View style={styles.pickedTileArrow}>
                        <Ionicons
                          name={isRTL ? 'arrow-back' : 'arrow-forward'}
                          size={16}
                          color="#FFFFFF"
                        />
                      </View>
                    </View>
                  </PressScale>
                </Reveal>
              ))}
            </ScrollView>
          )}
        </Reveal>


        <Reveal index={5}>
        {/* ALL AI MEAL RECOMMENDATIONS */}
  
          {allMeals.length > 0 ? (
            <View style={styles.sectionCard}>
              {/* Header */}
              <View style={styles.sectionCardHeader}>
                <IconBubble name="restaurant-outline" />
  
                <View style={styles.sectionHeaderTextWrap}>
                  <Text style={styles.sectionCardTitle} numberOfLines={2}>
                    {t('home.mealRecommendations')}
                  </Text>
  
                  <Text style={styles.sectionCardSubtitle} numberOfLines={2}>
                    {t('home.mealIdeasDesc')}
                  </Text>
                </View>
  
                <View style={styles.sectionBadgeWrap}>
                  <AiBadge text={t('home.nutritionBadge')} />
                </View>
              </View>
  
              {/* Summary */}
              <View style={styles.sectionSummary}>
                <View style={styles.sectionSummaryBody}>
                  <Text style={styles.sectionSummaryTitle} numberOfLines={2}>
                    {t('home.shifaPrepared', { count: allMeals.length })}
                  </Text>
  
                  <Text style={styles.sectionSummaryText}>
                    {t('home.mealChoose')}
                  </Text>
                </View>
              </View>
  
              {/* Numbered meal cards */}
              {(mealsExpanded ? allMeals : allMeals.slice(0, 2)).map(
                (meal, index) => (
                  <View
                    key={`${meal.title || meal.name}-${index}`}
                    style={styles.itemCard}
                  >
                    <View style={styles.itemTop}>
                      <View style={styles.itemNumber}>
                        <Text style={styles.itemNumberText}>{index + 1}</Text>
                      </View>
  
                      <View style={styles.itemTitleWrap}>
                        <Text style={styles.itemTitle} numberOfLines={2}>
                          {stripEmoji(meal.title || meal.name) || t('home.mealIdea')}
                        </Text>
                      </View>
                    </View>
  
                    {meal.recommendation ? (
                      <>
                        <Text style={styles.itemSectionLabel}>
                          {t('home.recommendation')}
                        </Text>
  
                        <Text style={styles.itemBodyText}>
                          {stripEmoji(meal.recommendation)}
                        </Text>
                      </>
                    ) : null}
  
                    {meal.reason ? (
                      <View style={styles.reasonBox}>
                        <Text style={styles.reasonTitle}>
                          {t('home.whyFits')}
                        </Text>
  
                        <Text style={styles.reasonText}>{stripEmoji(meal.reason)}</Text>
                      </View>
                    ) : null}
                  </View>
                )
              )}
  
              {/* Show more / less */}
              {allMeals.length > 2 ? (
                <TouchableOpacity
                  style={styles.planExpandButton}
                  onPress={() => setMealsExpanded(current => !current)}
                >
                  <Text style={styles.planExpandText}>
                    {mealsExpanded
                      ? t('home.showFewerMeals')
                      : t('home.viewAllMeals', { count: allMeals.length })}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>{t('home.noMeals')}</Text>
  
              <Text style={styles.emptyText}>{t('home.noMealsDesc')}</Text>
            </View>
          )}
        </Reveal>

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



    
        {/* MEDIA CAROUSEL */}
        <MediaCarousel />



        {/* SAFETY */}

        {warnings.length > 0 ? (
          <Reveal index={7}>
            <PressScale
              style={styles.safetyCard}
              onPress={() => setSafetyVisible(true)}
            >
              <IconBubble
                name="shield-checkmark-outline"
                color="#9C6910"
                tint="#FCEBC4"
              />

              <View style={{ flex: 1 }}>
                <Text style={styles.safetyTitle}>
                  {t('home.safety')}
                </Text>

                <Text style={styles.safetyText}>
                  {warnings.length === 1
                    ? t('home.safetyNote1')
                    : t('home.safetyNoteN', { count: warnings.length })}
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={20} color="#9C6910" />
            </PressScale>
          </Reveal>
        ) : null}


        {/* QUICK ACTIONS */}

        <Reveal index={8}>
          <View style={styles.sectionHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>
                {t('home.quickActions')}
              </Text>

              <Text style={styles.sectionSubtitle}>
                {t('home.quickDesc')}
              </Text>
            </View>
          </View>

          <View style={styles.quickActions}>
            {[
              {
                icon: 'camera-outline',
                color: '#087E60',
                tint: '#E5F8F2',
                label: t('home.scanMeal'),
                route: 'Meal',
              },
              {
                icon: 'footsteps-outline',
                color: '#2F6FD6',
                tint: '#E7F0FD',
                label: t('home.steps'),
                route: 'Steps',
              },
              {
                icon: 'flag-outline',
                color: '#B7791F',
                tint: '#FDF3E1',
                label: hasWeightGoal
                  ? t('home.weightGoal')
                  : t('home.setWeightGoal'),
                route: 'Profile',
              },
              {
                icon: 'people-outline',
                color: '#C2417A',
                tint: '#FCE9F1',
                label: t('home.community'),
                route: 'Community',
              },
            ].map(item => (
              <PressScale
                key={item.route}
                style={styles.quickTile}
                wrapperStyle={styles.quickTileWrap}
                onPress={() => navigation.navigate(item.route)}
              >
                <IconBubble
                  name={item.icon}
                  color={item.color}
                  tint={item.tint}
                  size={64}
                  iconSize={32}
                />

                <Text style={styles.quickTileLabel} numberOfLines={2}>
                  {item.label}
                </Text>

                {item.route === 'Profile' && !hasWeightGoal ? (
                  <Text style={styles.quickTileHint} numberOfLines={1}>
                    {t('home.addTarget')}
                  </Text>
                ) : null}
              </PressScale>
            ))}
          </View>

          {hasWeightGoal ? (
            <PressScale
              style={styles.goalCard}
              onPress={() => navigation.navigate('Profile')}
            >
              <View style={styles.goalTopRow}>
                <Text style={styles.goalTitle}>
                  {t('home.weightGoal')}
                </Text>

                <Text style={styles.goalPercent}>
                  {Math.round(Number(weightGoal.progress_percent) || 0)}%
                </Text>
              </View>

              <ProgressBar percent={weightGoal.progress_percent} />

              <View style={styles.goalBottomRow}>
                <Text style={styles.goalMeta}>
                  {weightGoal.current_weight ?? profile?.weight ?? '—'} kg
                  {' → '}
                  {weightGoal.target_weight ?? '—'} kg
                </Text>

                <Text style={styles.goalMeta}>
                  {remaining <= 0
                    ? t('home.goalAchieved')
                    : t('home.kgRemaining', { kg: remaining.toFixed(1) })}
                </Text>
              </View>
            </PressScale>
          ) : null}
        </Reveal>


        {/* DASHBOARD */}

        <Reveal index={9}>
          <View style={styles.sectionHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>
                {t('home.healthDashboard')}
              </Text>

              <Text style={styles.sectionSubtitle}>
                {t('home.dashboardDesc')}
              </Text>
            </View>
          </View>

          <View style={styles.kpiGrid}>
            <MetricCard
              icon="restaurant-outline"
              value={compactNumber(caloriesIn)}
              label={t('home.caloriesEaten')}
            />

            <MetricCard
              icon="flame-outline"
              value={compactNumber(caloriesBurned)}
              label={t('home.caloriesBurned')}
            />

            <MetricCard
              icon="pulse-outline"
              value={
                consistency !== null
                  ? `${Math.round(consistency)}%`
                  : '—'
              }
              label={t('home.consistency')}
            />

            <MetricCard
              icon={weightTrendIcon}
              value={
                weeklyChange !== null
                  ? `${weeklyChange} ${t('home.kgUnit')}`
                  : '—'
              }
              label={t('home.weeklyTrend')}
            />
          </View>

          <PressScale
            style={styles.dashboardToggle}
            onPress={() => setDashboardExpanded(current => !current)}
          >
            <Ionicons name="stats-chart-outline" size={16} color="#087E60" />

            <Text style={styles.dashboardToggleText}>
              {dashboardExpanded
                ? t('home.hideGraphs')
                : t('home.viewGraphs')}
            </Text>

            <Ionicons
              name={dashboardExpanded ? 'chevron-up' : 'chevron-down'}
              size={18}
              color="#087E60"
            />
          </PressScale>
        </Reveal>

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
                  {t('home.graphCalories')}
                </Text>

                <Text
                  style={
                    styles.graphSubtitle
                  }
                >
                  {t('home.last7')}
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
                     {t('home.caloriesBurned')}
                  </Text>

                  <Text style={styles.graphSubtitle}>
                     {t('home.last7')}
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
                  {t('home.weight')}
                </Text>

                <Text
                  style={
                    styles.graphSubtitle
                  }
                >
                  {t('home.weightHistory')}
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
                  {t('home.consistency')}
                </Text>

                <Text
                  style={
                    styles.graphSubtitle
                  }
                >
                  {t('home.dailyScore')}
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
                  {t('home.graphCheckins')}
                </Text>

                <Text
                  style={
                    styles.graphSubtitle
                  }
                >
                  {t('home.graphCheckinsDesc')}
                </Text>
              </View>

              <MiniBarChart
                data={graphs.checkins}
                valueKey="checkin_count"
              />
            </View>
          </View>
        )}




        {/* PROFILE */}

        <Reveal index={10}>
          <View style={styles.sectionHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>
                {t('home.yourProfile')}
              </Text>

              <Text style={styles.sectionSubtitle}>
                {t('home.profileDesc')}
              </Text>
            </View>

            <TouchableOpacity onPress={() => navigation.navigate('Profile')}>
              <Text style={styles.seeAll}>
                {t('profile.editProfile') + (isRTL ? ' ←' : ' →')}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.profileRow}>
            <MetricCard
              icon="scale-outline"
              value={`${profile?.weight || '—'} ${profile?.weight_unit || 'kg'}`}
              label={t('home.weight')}
            />

            <MetricCard
              icon="resize-outline"
              value={`${profile?.height || '—'} ${profile?.height_unit || 'cm'}`}
              label={t('home.height')}
            />

            <MetricCard
              icon="flag-outline"
              value={formatLabel(mainGoal, t)}
              label={t('home.mainGoal')}
              accent
            />
          </View>
        </Reveal>
      </ScrollView>


      {/* FLOATING CHAT */}

      <View style={styles.floatingChatWrap} pointerEvents="box-none">
        <PressScale
          style={styles.floatingChat}
          onPress={() => navigation.navigate('Chat')}
          accessibilityRole="button"
          accessibilityLabel={t('home.askShifa')}
        >
          <Ionicons name="chatbubble-ellipses" size={24} color="#FFFFFF" />
        </PressScale>
      </View>


      {/* CHECK-IN MODAL */}

      <Modal
        visible={checkInVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCheckInVisible(false)}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={{ flex: 1 }}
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
                  {t('home.checkinHelp')}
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
                {MOODS.map(mood => (
                  <TouchableOpacity
                    key={mood}
                    style={[
                      styles
                        .feelingButton,

                      checkIn.feeling ===
                        mood &&
                        styles
                          .feelingButtonActive,
                    ]}
                    onPress={() =>
                      setCheckIn(
                        previous => ({
                          ...previous,
                          feeling:
                            mood,
                        })
                      )
                    }
                  >
                    <Text
                      style={[
                        styles
                          .feelingText,
                        checkIn.feeling ===
                          mood &&
                          styles
                            .feelingTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {t(`home.mood_${mood}`)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={[
                  styles.primaryButton,
                  savingCheckin && styles.primaryButtonBusy,
                ]}
                onPress={submitCheckIn}
                disabled={savingCheckin}
              >
                {savingCheckin ? (
                  <View style={styles.savingRow}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.primaryButtonText}>
                      {t('home.savingCheckin')}
                    </Text>
                  </View>
                ) : (
                  <Text
                    style={
                      styles
                        .primaryButtonText
                    }
                  >
                    {t('home.saveCheckin')}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
          </KeyboardAvoidingView>
        </TouchableWithoutFeedback>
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
                      ?.name
                  }
                </Text>

                <Text
                  style={
                    styles
                      .modalSubtitle
                  }
                >
                  {t('home.productInsight')}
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
              keyboardShouldPersistTaps="handled"
            >
              <AiBadge text={t('home.whySelected')} />

              <Text
                style={
                  styles.modalSectionTitle
                }
              >
                {t('home.matchBadge')}
              </Text>

              <Text
                style={
                  styles.modalBodyText
                }
              >
                {selectedProduct
                  ?.reason ||
                  t('home.selectedFromProfile')}
              </Text>

              {productBenefits(selectedProduct).length >
              0 ? (
                <>
                  <Text
                    style={
                      styles
                        .modalSectionTitle
                    }
                  >
                    {t('home.keyBenefits')}
                  </Text>

                  {productBenefits(selectedProduct)
                    .slice(0, 3)
                    .map(
                      (
                        benefit,
                        index
                      ) => (
                        <Text
                          key={`benefit-${index}`}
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

              {selectedProduct ? (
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
                    {t('home.loyaltyPointsPlus', {
                      points: ORDER_POINTS_PER_ITEM,
                    })}
                  </Text>

                  <Text
                    style={
                      styles
                        .modalRewardText
                    }
                  >
                    {(() => {
                      const after = getLevelProgress(points + ORDER_POINTS_PER_ITEM);
                      return after.next_level
                        ? t('home.pointsAway', {
                            points: after.points_to_next_level,
                            level: after.next_level,
                          })
                        : t('rewards.maxLevel');
                    })()}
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
                  {t('home.viewProduct') + (isRTL ? ' ←' : ' →')}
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
                  {t('home.safetyInformation')}
                </Text>

                <Text
                  style={
                    styles
                      .modalSubtitle
                  }
                >
                  {t('home.safetyDesc')}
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
                    key={`warning-${index}`}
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
                      {stripEmoji(warning)}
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
  iconBubble: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  skeleton: {
    backgroundColor: '#E6ECE9',
    borderRadius: 10,
  },

  pointsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFF8E8',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },

  pointsPillText: {
    color: '#6E5A35',
    fontSize: 13,
    fontWeight: '800',
  },

  headerIconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  metricIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },

  insightTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  workoutIntro: {
    color: '#6D7471',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 12,
  },

  metaChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },

  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F2F7F5',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: '100%',
  },

  metaChipText: {
    color: '#2F4F46',
    fontSize: 12,
    fontWeight: '700',
  },

  workoutSteps: {
    marginTop: 16,
  },

  workoutStep: {
    flexDirection: 'row',
    gap: 12,
  },

  workoutStepRail: {
    alignItems: 'center',
    width: 28,
  },

  workoutStepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F2F7F5',
    borderWidth: 1.5,
    borderColor: '#BCEBDD',
    alignItems: 'center',
    justifyContent: 'center',
  },

  workoutStepDotMain: {
    backgroundColor: '#00A77B',
    borderColor: '#00A77B',
  },

  workoutStepDotText: {
    color: '#087E60',
    fontSize: 12,
    fontWeight: '800',
  },

  workoutStepDotTextMain: {
    color: '#FFFFFF',
  },

  workoutStepLine: {
    flex: 1,
    width: 2,
    minHeight: 12,
    backgroundColor: '#DDE7E3',
    marginVertical: 3,
  },

  workoutStepBody: {
    flex: 1,
    paddingBottom: 14,
    paddingTop: 4,
  },

  workoutStepLabel: {
    color: '#087E60',
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 2,
  },

  workoutStepText: {
    color: '#1C1C1E',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },

  workoutStartButton: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#00A77B',
    borderRadius: 16,
    paddingVertical: 14,
  },

  workoutStartText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },

  quickTileWrap: {
    flexBasis: '47%',
    flexGrow: 1,
  },

  quickTile: {
    minHeight: 150,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingVertical: 20,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#EDF2EF',
    shadowColor: '#173D30',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },

  quickTileLabel: {
    color: '#1C1C1E',
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
  },

  quickTileHint: {
    color: '#858585',
    fontSize: 11,
    marginTop: -6,
    textAlign: 'center',
  },

  goalCard: {
    marginHorizontal: 16,
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#EDF2EF',
  },

  goalTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },

  goalTitle: {
    color: '#1C1C1E',
    fontSize: 14,
    fontWeight: '800',
  },

  goalPercent: {
    color: '#00A77B',
    fontSize: 16,
    fontWeight: '900',
  },

  goalBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },

  goalMeta: {
    color: '#6D7471',
    fontSize: 12,
  },

  progressTrackLarge: {
    height: 10,
    borderRadius: 5,
    backgroundColor: '#E9ECEB',
    overflow: 'hidden',
  },

  progressFillLarge: {
    height: 10,
    borderRadius: 5,
    backgroundColor: '#00A77B',
  },
  sessionCard: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#E4ECE8',
  },

  sessionEyebrow: {
    color: '#087E60',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },

  sessionTitle: {
    color: '#1C1C1E',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },

  sessionMeta: {
    color: '#6D7471',
    fontSize: 12,
    marginTop: 4,
  },

  sessionButton: {
    backgroundColor: '#00A77B',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },

  sessionButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },

  pickedRow: {
    paddingHorizontal: 16,
    paddingBottom: 6,
    gap: 12,
  },

  pickedTile: {
    width: PRODUCT_CARD_WIDTH,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E4ECE8',
    shadowColor: '#173D30',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },

  pickedTileImage: {
    height: 150,
    borderRadius: 16,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },

  pickedTopBadge: {
    position: 'absolute',
    top: 8,
    start: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#00A77B',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },

  pickedTopBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },

  pickedSaleBadge: {
    position: 'absolute',
    top: 8,
    end: 8,
    backgroundColor: '#E5484D',
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },

  pickedSaleBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },

  pickedTileName: {
    color: '#1C1C1E',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 10,
    minHeight: 38,
  },

  pickedTileReason: {
    color: '#6D7471',
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
    minHeight: 30,
  },

  pickedTileFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 8,
  },

  pickedTilePrice: {
    color: '#00A77B',
    fontSize: 16,
    fontWeight: '900',
  },

  pickedTileArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#00A77B',
    alignItems: 'center',
    justifyContent: 'center',
  },

  pickedCard: {
    marginHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: '#E4ECE8',
  },

  pickedImageWrap: {
    width: 84,
    height: 84,
    borderRadius: 16,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },

  pickedInitial: {
    color: '#087E60',
    fontSize: 30,
    fontWeight: '800',
  },

  pickedReason: {
    color: '#6D7471',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },

  pickedPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },

  pickedOldPrice: {
    color: '#A6A6A6',
    fontSize: 12,
    textDecorationLine: 'line-through',
  },

  quizStep: {
    marginTop: 18,
    backgroundColor: '#E5F8F2',
    borderRadius: 16,
    padding: 14,
  },

  quizStepLabel: {
    color: '#087E60',
    fontSize: 11,
    fontWeight: '800',
  },

  quizStepQuestion: {
    color: '#1C1C1E',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 22,
    marginTop: 6,
    marginBottom: 10,
  },

  quizOption: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E6E8E7',
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginBottom: 8,
  },

  quizOptionCorrect: {
    borderColor: '#00A77B',
  },

  quizOptionWrong: {
    borderColor: '#E5484D',
    backgroundColor: '#FFF1F1',
  },

  quizOptionText: {
    color: '#363636',
    fontSize: 14,
  },

  quizOptionTextCorrect: {
    color: '#087E60',
    fontWeight: '800',
  },

  quizStepResult: {
    color: '#087E60',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  screen: {
    flex: 1,
    backgroundColor: '#F6F8F7',
  },

  container: {
    flex: 1,
  },

  content: {
    /*
     * Keeps the last cards clear of the floating Ask Shifa button:
     * button offset (22) + button height (~50) + breathing room.
     */
    paddingBottom: 140,
  },

  loadingContainer: {
    flex: 1,
    backgroundColor: '#F6F8F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  planCard: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E7EEEA',
    shadowColor: '#173D30',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  planSection: {
    backgroundColor: '#F7FAF8',
    borderRadius: 16,
    padding: 14,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#EDF2EF',
  },

  planSectionTitle: {
    color: '#202C27',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 5,
  },

  planSectionText: {
    color: '#6B7770',
    fontSize: 12,
    lineHeight: 19,
  },

  planExpandButton: {
    marginTop: 14,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  planExpandText: {
    color: '#087E60',
    fontSize: 13,
    fontWeight: '800',
  },
  header: {
    gap: 10,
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
    lineHeight: 21,
    fontWeight: '700',
  },

  phaseExerciseDose: {
    marginTop: 3,
    color: '#737876',
    fontSize: 12,
    lineHeight: 18,
  },

  phaseFallbackText: {
    color: '#737876',
    fontSize: 13,
    lineHeight: 20,
  },

  heroCard: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: '#00A77B',
    borderRadius: 24,
    padding: 20,
    overflow: 'hidden',
    shadowColor: '#00A77B',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 6,
  },

  heroBlobLarge: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(255,255,255,0.08)',
    top: -90,
    end: -70,
  },

  heroBlobSmall: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.06)',
    bottom: -50,
    start: -30,
  },

  heroSkeleton: {
    backgroundColor: 'rgba(255,255,255,0.25)',
  },

  heroFocusLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
    backgroundColor: '#E5F8F2',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
  },

  aiBadgeText: {
    color: '#087E60',
    fontWeight: '700',
    fontSize: 9,
  },
  phaseExerciseBlock: {
    width: '100%',
    marginTop: 14,
  },

  phaseExerciseInfo: {
    width: '100%',
    marginBottom: 2,
  },

  phaseExerciseName: {
    color: '#1C1C1E',
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '700',
    textAlign: 'left',
  },

  phaseExerciseDose: {
    marginTop: 3,
    color: '#737876',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'left',
  },



  exerciseVideo: {
    width: '100%',
    height: '100%',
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
    gap: 12,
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
    color: '#6D7471',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    marginTop: 4,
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
    backgroundColor: '#E5F8F2',
    padding: 13,
  },

  aiReasonTitle: {
    color: '#087E60',
    fontWeight: '800',
    fontSize: 12,
  },

  aiReasonText: {
    color: '#41675C',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 4,
  },


  primaryButtonBusy: {
    opacity: 0.75,
  },

  savingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
    backgroundColor: '#E5F8F2',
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
    color: '#087E60',
    fontSize: 15,
    fontWeight: '900',
  },

  weeklyStatLabel: {
    color: '#41675C',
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
    color: '#087E60',
    fontWeight: '800',
  },

  weeklyInsightText: {
    marginTop: 5,
    fontSize: 12,
    lineHeight: 19,
    color: '#41675C',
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
    width: 160,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    padding: 12,
    overflow: 'hidden',
  },

  productTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent:
      'space-between',
    gap: 8,
  },

  productImage: {
    width: '100%',
    height: '100%',
    borderRadius: 15,
  },
  productEmojiCircle: {
    width: 130,
    height: 130,
    borderRadius: 14,
    backgroundColor: '#E5F8F2',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },

  productEmoji: {
    fontSize: 29,
  },

  productName: {
    color: '#1C1C1E',
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
    width: '100%',
    marginTop: 12,
    minHeight: 36,
  },

  productPrice: {
    color: '#00A77B',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 7,
    flexShrink: 1,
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
    maxWidth: 120,
    flexWrap: 'wrap',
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
    gap: 12,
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
    borderRadius: 16,
    minHeight: 48,
    paddingHorizontal: 16,
    gap: 8,
    backgroundColor: '#E5F8F2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent:
      'space-between',
  },

  dashboardToggleText: {
    flex: 1,
    color: '#087E60',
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
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: 16,
    columnGap: 12,
    rowGap: 12,
  },
  quickAction: {
    width: '48%',
    height: 155,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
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


  floatingChatWrap: {
    position: 'absolute',
    end: 18,
    bottom: 18,
  },

  floatingChat: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#00A77B',
    borderRadius: 27,
    shadowColor: '#00A77B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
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
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 4,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#E6E8E7',
    alignItems: 'center',
    justifyContent: 'center',
  },

  feelingButtonActive: {
    backgroundColor: '#E5F8F2',
    borderColor: '#00A77B',
  },

  feelingText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#626262',
  },

  feelingTextActive: {
    color: '#087E60',
    fontWeight: '800',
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
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },

  exerciseMediaText: {
    flex: 1,
  },

  exerciseLineText: {
    color: '#1C1C1E',
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '700',
    textAlign: 'left',
  },

  exerciseDoseText: {
    marginTop: 4,
    color: '#737876',
    fontSize: 12,
    lineHeight: 18,
  },

  exerciseEquipmentText: {
    marginTop: 4,
    color: '#818683',
    fontSize: 11,
  },

  exerciseVideoContainer: {
    width: '100%',
    height: 250,
    marginTop: 12,
    overflow: 'hidden',
    borderRadius: 18,
    backgroundColor: '#F5F1E8',
  },



  phaseMediaCard: {
    marginTop: 12,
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

  workoutEyebrow: {
    color: '#087E60',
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
    backgroundColor: '#E5F8F2',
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
    color: '#087E60',
    fontSize: 12,
    fontWeight: '900',
  },

  mealPlanSummaryText: {
    color: '#41675C',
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
    backgroundColor: '#E5F8F2',
    borderRadius: 18,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginLeft: 7,
  },

  mealAiPillText: {
    color: '#087E60',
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
    color: '#087E60',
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
    backgroundColor: '#E5F8F2',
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
    color: '#087E60',
    fontSize: 12,
    fontWeight: '900',
  },

  loyaltyMessageText: {
    color: '#41675C',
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

  // =========================
  // SHARED SECTION SYSTEM (Workout + Meals)
  // =========================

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

  sectionHeaderIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#E5F8F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 10,
  },

  sectionHeaderEmoji: {
    fontSize: 20,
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

  sectionBadgeWrap: {
    flexShrink: 0,
    maxWidth: '38%',
    marginStart: 8,
  },

  sectionSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 17,
    backgroundColor: '#F4F6F5',
  },

  sectionSummaryIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    marginEnd: 10,
  },

  sectionSummaryEmoji: {
    fontSize: 20,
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

  itemCard: {
    marginTop: 10,
    borderRadius: 18,
    padding: 14,
    backgroundColor: '#F7FAF8',
    borderWidth: 1,
    borderColor: '#EDF2EF',
  },
  itemCard: {
    width: '100%',
    marginTop: 14,
    padding: 16,
    borderRadius: 22,
    backgroundColor: '#FAFCFB',
    borderWidth: 1,
    borderColor: '#E4ECE8',
    alignItems: 'stretch',
    overflow: 'hidden',
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  itemNumber: {
    width: 36,
    height: 36,
    borderRadius: 13,
    backgroundColor: '#00A77B',
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 10,
  },

  itemNumberText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },

  itemTitleWrap: {
    flex: 1,
    minWidth: 0,
  },

  itemLabel: {
    color: '#00A77B',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },

  itemTitle: {
    color: '#1C1C1E',
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '900',
    marginTop: 2,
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

  itemSectionLabel: {
    color: '#4B4B4B',
    fontSize: 11,
    fontWeight: '900',
    marginTop: 12,
    marginBottom: 4,
  },

  itemBodyText: {
    color: '#626262',
    fontSize: 12,
    lineHeight: 19,
  },

  itemBodySpacing: {
    marginTop: 10,
  },

  exerciseList: {
    marginTop: 10,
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

  exerciseLineText: {
    flex: 1,
    color: '#4B4B4B',
    fontSize: 12,
    lineHeight: 19,
  },

  reasonBox: {
    marginTop: 12,
    borderRadius: 16,
    padding: 12,
    backgroundColor: '#F4F6F5',
  },

  reasonTitle: {
    fontSize: 11,
    color: '#344054',
    fontWeight: '800',
  },

  reasonText: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 17,
    color: '#475467',
  },

  rowReverse: {
    flexDirection: 'row-reverse',
  },
});
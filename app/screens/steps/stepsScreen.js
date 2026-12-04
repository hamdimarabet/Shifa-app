import { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, StyleSheet, ActivityIndicator, TouchableOpacity
} from 'react-native';
import { Pedometer } from 'expo-sensors';
import { useLanguage } from '../../context/LanguageContext';

const GOAL_STEPS = 10000;

const WEEK_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const DAY_LABELS = {
  ar: { sun: 'أحد', mon: 'إثن', tue: 'ثلا', wed: 'أرب', thu: 'خمي', fri: 'جمع', sat: 'سبت' },
  fr: { sun: 'Dim', mon: 'Lun', tue: 'Mar', wed: 'Mer', thu: 'Jeu', fri: 'Ven', sat: 'Sam' },
  en: { sun: 'Sun', mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat' },
};

const TIPS = [
  {
    emoji: '🚶',
    ar: '10,000 خطوة تحرق حوالي 400 سعرة حرارية',
    fr: '10 000 pas brûlent environ 400 calories',
    en: '10,000 steps burns about 400 calories',
  },
  {
    emoji: '⏰',
    ar: 'امشِ 5 دقائق كل ساعة في العمل',
    fr: 'Marchez 5 minutes toutes les heures au travail',
    en: 'Take a 5 min walk every hour at work',
  },
  {
    emoji: '🎯',
    ar: 'زِد هدفك بـ500 خطوة كل أسبوع',
    fr: 'Augmentez votre objectif de 500 pas chaque semaine',
    en: 'Increase your goal by 500 steps each week',
  },
  {
    emoji: '🌅',
    ar: 'المشي صباحاً ينشّط الأيض طوال اليوم',
    fr: 'La marche matinale stimule le métabolisme toute la journée',
    en: 'Morning walks boost your metabolism all day',
  },
];

const DATE_LOCALE = { ar: 'ar-TN', fr: 'fr-FR', en: 'en-US' };

export default function StepsScreen({ navigation }) {
  const { t, isRTL, language } = useLanguage();

  const [steps, setSteps] = useState(0);
  const [available, setAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [weeklyData, setWeeklyData] = useState([]);
  const [subscription, setSubscription] = useState(null);

  useEffect(() => {
    checkPedometer();
    loadWeekly();
    return () => subscription?.remove();
  }, []);

  const checkPedometer = async () => {
    try {
      /*
       * Expo Go often reports the pedometer as unavailable, and the
       * call can hang. The timeout keeps the screen from freezing.
       */
      const isAvailable = await Promise.race([
        Pedometer.isAvailableAsync(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('timeout')), 3000)
        ),
      ]);

      setAvailable(isAvailable);

      if (isAvailable) {
        const end = new Date();
        const start = new Date();
        start.setHours(0, 0, 0, 0);

        try {
          const { steps: todaySteps } = await Pedometer.getStepCountAsync(start, end);
          setSteps(todaySteps || 0);
        } catch {
          setSteps(0);
        }

        try {
          const sub = Pedometer.watchStepCount(result => setSteps(result.steps));
          setSubscription(sub);
        } catch {
          // watching is not supported everywhere; the daily total still shows
        }
      } else {
        setSteps(4328);
      }
    } catch {
      setAvailable(false);
      setSteps(4328);
    } finally {
      setLoading(false);
    }
  };

  const loadWeekly = () => {
    setWeeklyData([
      { key: 'mon', steps: 6200 },
      { key: 'tue', steps: 8400 },
      { key: 'wed', steps: 5100 },
      { key: 'thu', steps: 9800 },
      { key: 'fri', steps: 7300 },
      { key: 'sat', steps: 11200 },
      { key: 'sun', steps: 4500 },
    ]);
  };

  const caloriesBurned = Math.round(steps * 0.04);
  const distanceKm = (steps * 0.0008).toFixed(2);
  const progressPercent = Math.min((steps / GOAL_STEPS) * 100, 100);
  const maxSteps = Math.max(...weeklyData.map(d => d.steps), 1);

  const stepColor = (value) => {
    if (value >= GOAL_STEPS) return '#1D9E75';
    if (value >= 7000) return '#F59E0B';
    return '#EF4444';
  };

  const dayLabel = (key) =>
    (DAY_LABELS[language] || DAY_LABELS.en)[key];

  const tipText = (tip) => tip[language] || tip.en;

  const goBack = () => {
    if (navigation?.canGoBack()) {
      navigation.goBack();
    } else {
      navigation?.navigate('Home');
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1D9E75" />
      </View>
    );
  }

  const rtlText = { textAlign: isRTL ? 'right' : 'left' };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <View style={styles.backBtnInner}>
            <Text style={styles.backArrow}>{language === 'ar' ? '›' : '‹'}</Text>
            <Text style={styles.backText}>
              {language === 'ar' ? 'رجوع' : language === 'fr' ? 'Retour' : 'Back'}
            </Text>
          </View>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, rtlText, { marginTop: 10 }]}>{t('steps.title')}</Text>
        <Text style={[styles.headerSub, rtlText]}>
          {new Date().toLocaleDateString(DATE_LOCALE[language] || 'en-US', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
          })}
        </Text>
      </View>

      {!available ? (
        <View style={styles.warningCard}>
          <Text style={[styles.warningText, rtlText]}>
            ⚠️ {t('steps.notAvailable')}
          </Text>
        </View>
      ) : null}

      {/* Main circle */}
      <View style={styles.stepsCard}>
        <View style={styles.stepsCircle}>
          <Text style={styles.stepsValue}>{steps.toLocaleString()}</Text>
          <Text style={styles.stepsLabel}>{t('steps.stepsToday')}</Text>
        </View>

        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            <View
              style={[
                styles.progressFill,
                { width: `${progressPercent}%`, backgroundColor: stepColor(steps) },
              ]}
            />
          </View>
          <Text style={styles.progressLabel}>
            {t('steps.goal')}: {GOAL_STEPS.toLocaleString()}
            {steps >= GOAL_STEPS
              ? ` ✅ ${t('steps.achieved')}`
              : ` — ${(GOAL_STEPS - steps).toLocaleString()} ${t('steps.toGo')}`}
          </Text>
        </View>
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statEmoji}>🔥</Text>
          <Text style={styles.statValue}>{caloriesBurned}</Text>
          <Text style={styles.statLabel}>{t('steps.calories')}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statEmoji}>📍</Text>
          <Text style={styles.statValue}>{distanceKm} km</Text>
          <Text style={styles.statLabel}>{t('steps.distance')}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statEmoji}>⏱️</Text>
          <Text style={styles.statValue}>{Math.round(steps / 100)} min</Text>
          <Text style={styles.statLabel}>{t('steps.activeTime')}</Text>
        </View>
      </View>

      {/* Weekly chart */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, rtlText]}>{t('steps.weekly')}</Text>
        <View style={styles.chart}>
          {weeklyData.map((day, i) => (
            <View key={i} style={styles.chartBar}>
              <Text style={styles.chartValue}>
                {day.steps >= 1000
                  ? `${(day.steps / 1000).toFixed(1)}k`
                  : day.steps}
              </Text>
              <View style={styles.chartBarContainer}>
                <View
                  style={[
                    styles.chartBarFill,
                    {
                      height: `${(day.steps / maxSteps) * 100}%`,
                      backgroundColor: stepColor(day.steps),
                    },
                  ]}
                />
              </View>
              <Text style={styles.chartDay}>{dayLabel(day.key)}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Tips */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, rtlText]}>💡 {t('steps.tips')}</Text>
        {TIPS.map((tip, i) => (
          <View key={i} style={styles.tipRow}>
            <Text style={styles.tipEmoji}>{tip.emoji}</Text>
            <Text style={[styles.tipText, rtlText]}>{tipText(tip)}</Text>
          </View>
        ))}
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f8f8' },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { padding: 24, paddingTop: 60, backgroundColor: '#fff' },
  backBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E8F8F2',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    alignSelf: 'flex-start',
    marginBottom: 10,
  },
  backArrow: { fontSize: 22, color: '#1D9E75', fontWeight: '700', lineHeight: 24 },
  backText: { fontSize: 15, fontWeight: '700', color: '#1D9E75' },
  headerTitle: { fontSize: 24, fontWeight: '700', color: '#1a1a1a' },
  headerSub: { fontSize: 14, color: '#888', marginTop: 4 },
  warningCard: { margin: 16, backgroundColor: '#FFF9E6', borderRadius: 12, padding: 12 },
  warningText: { fontSize: 12, color: '#F59E0B', lineHeight: 18 },
  stepsCard: { margin: 16, backgroundColor: '#fff', borderRadius: 20, padding: 24, alignItems: 'center', elevation: 2 },
  stepsCircle: { width: 180, height: 180, borderRadius: 90, backgroundColor: '#E1F5EE', alignItems: 'center', justifyContent: 'center', marginBottom: 24, borderWidth: 8, borderColor: '#1D9E75' },
  stepsValue: { fontSize: 40, fontWeight: '700', color: '#1D9E75' },
  stepsLabel: { fontSize: 13, color: '#888', marginTop: 4, textAlign: 'center' },
  progressContainer: { width: '100%' },
  progressBar: { height: 8, backgroundColor: '#eee', borderRadius: 4, marginBottom: 8 },
  progressFill: { height: 8, borderRadius: 4 },
  progressLabel: { fontSize: 12, color: '#888', textAlign: 'center' },
  statsRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, marginBottom: 12 },
  statCard: { flex: 1, backgroundColor: '#fff', borderRadius: 14, padding: 14, alignItems: 'center', elevation: 1 },
  statEmoji: { fontSize: 24, marginBottom: 6 },
  statValue: { fontSize: 16, fontWeight: '700', color: '#1a1a1a', marginBottom: 2 },
  statLabel: { fontSize: 10, color: '#888', textAlign: 'center' },
  section: { backgroundColor: '#fff', margin: 16, marginTop: 0, marginBottom: 12, borderRadius: 16, padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#1a1a1a', marginBottom: 16 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 160 },
  chartBar: { flex: 1, alignItems: 'center', gap: 6 },
  chartValue: { fontSize: 9, color: '#888' },
  chartBarContainer: { width: '60%', height: 100, justifyContent: 'flex-end' },
  chartBarFill: { width: '100%', borderRadius: 4, minHeight: 4 },
  chartDay: { fontSize: 11, color: '#888', fontWeight: '500' },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: '#f0f0f0' },
  tipEmoji: { fontSize: 20 },
  tipText: { fontSize: 13, color: '#444', flex: 1, lineHeight: 20 },
});
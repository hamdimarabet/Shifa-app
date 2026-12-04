import { useState, useCallback } from 'react';
import {
  View, Text, ScrollView,
  StyleSheet, ActivityIndicator
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../lib/supabase';
import { CHECKIN_POINTS, QUIZ_POINTS, APP_TIME_POINTS, getMilestones } from '../../lib/loyalty';
import { useLanguage } from '../../context/LanguageContext';

/* Level names stay as stored values; only labels around them are translated. */
const LEVELS = [
  { name: 'Bronze', min: 0, max: 999, color: '#CD7F32', icon: 'medal' },
  { name: 'Silver', min: 1000, max: 1999, color: '#C0C0C0', icon: 'medal' },
  { name: 'Gold', min: 2000, max: 4999, color: '#FFD700', icon: 'trophy' },
  { name: 'Platinum', min: 5000, max: 99999, color: '#1D9E75', icon: 'diamond' },
];

export default function LoyaltyScreen() {
  const { t, isRTL, language } = useLanguage();

  const [loyalty, setLoyalty] = useState(null);
  const [milestones, setMilestones] = useState({});
  const [hasOrdered, setHasOrdered] = useState(false);
  const [loading, setLoading] = useState(true);

  // Reload every time the tab is shown, so new points and badges appear.
  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [])
  );

  const fetchData = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) return;

      const [{ data: loyaltyData }, { count: orderCount }, savedMilestones] =
        await Promise.all([
          supabase.from('loyalty').select('*').eq('id', user.id).maybeSingle(),
          supabase
            .from('orders')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', user.id),
          getMilestones(user.id),
        ]);

      setLoyalty(loyaltyData);
      setHasOrdered((orderCount || 0) > 0);
      setMilestones(savedMilestones || {});
    } catch (error) {
      console.log('LOYALTY FETCH ERROR:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1D9E75" />
      </View>
    );
  }

  const points = loyalty?.points || 0;
  const currentLevel =
    LEVELS.find(l => points >= l.min && points <= l.max) || LEVELS[0];
  const nextLevel = LEVELS[LEVELS.indexOf(currentLevel) + 1];
  const progressPercent = nextLevel
    ? ((points - currentLevel.min) / (nextLevel.min - currentLevel.min)) * 100
    : 100;

  const EARN_ACTIONS = [
    { key: 'earnBuy', pts: 100, icon: 'bag-handle-outline' },
    { key: 'earnDaily', pts: CHECKIN_POINTS, icon: 'calendar-outline' },
    { key: 'earnQuiz', pts: QUIZ_POINTS, icon: 'help-circle-outline' },
    { key: 'earnOpen', pts: APP_TIME_POINTS, icon: 'time-outline' },
  ];

  const REWARDS = [
    { points: 500, icon: 'car-outline', labelKey: 'rewardDelivery' },
    { points: 1000, icon: 'pricetag-outline', labelKey: 'rewardDiscount' },
    { points: 2000, icon: 'gift-outline', labelKey: 'rewardFree' },
    { points: 5000, icon: 'ribbon-outline', labelKey: 'rewardVip' },
  ];

  /* Reward labels live here so the file stays readable. */
  const REWARD_TEXT = {
    rewardDelivery: {
      ar: ['توصيل مجاني', 'توصيل مجاني على طلبك القادم'],
      fr: ['Livraison offerte', 'Livraison gratuite sur votre prochaine commande'],
      en: ['Free delivery', 'Free delivery on your next order'],
    },
    rewardDiscount: {
      ar: ['خصم 10%', 'خصم 10% على مشترياتك القادمة'],
      fr: ['10% de remise', '10% sur votre prochain achat'],
      en: ['10% discount', '10% off your next purchase'],
    },
    rewardFree: {
      ar: ['منتج مجاني', 'اختر أي مكمل غذائي مجاناً'],
      fr: ['Produit offert', 'Choisissez un complément gratuitement'],
      en: ['Free supplement', 'Choose any supplement for free'],
    },
    rewardVip: {
      ar: ['باقة VIP', 'باقة صحية كاملة بقيمة 200 د.ت'],
      fr: ['Pack VIP', 'Pack bien-être complet de 200 TND'],
      en: ['VIP package', 'Full wellness package worth 200 TND'],
    },
  };

  const BADGES = [
    { id: 'first_login', icon: 'hand-left-outline', ar: ['أول دخول', 'انضممت إلى شفاء'], fr: ['Première connexion', 'Rejoint Shifa'], en: ['First login', 'Joined Shifa'] },
    { id: 'first_chat', icon: 'chatbubbles-outline', ar: ['مستكشف', 'أول محادثة مع شفاء'], fr: ['Explorateur IA', 'Premier chat avec Shifa'], en: ['AI explorer', 'First chat with Shifa'] },
    { id: 'first_scan', icon: 'camera-outline', ar: ['محلل الوجبات', 'حلّلت أول وجبة'], fr: ['Scanner de repas', 'Premier repas analysé'], en: ['Meal scanner', 'Scanned first meal'] },
    { id: 'first_purchase', icon: 'bag-check-outline', ar: ['أول طلب', 'أول عملية شراء'], fr: ['Premier achat', 'Première commande'], en: ['Shifa shopper', 'First purchase'] },
    { id: 'points_500', icon: 'star-outline', ar: ['نجم صاعد', 'وصلت 500 نقطة'], fr: ['Étoile montante', '500 points atteints'], en: ['Rising star', 'Reached 500 points'] },
    { id: 'points_1000', icon: 'trophy-outline', ar: ['بطل الصحة', 'وصلت 1000 نقطة'], fr: ['Héros santé', '1000 points atteints'], en: ['Health hero', 'Reached 1000 points'] },
    { id: 'points_2000', icon: 'medal-outline', ar: ['عضو ذهبي', 'وصلت 2000 نقطة'], fr: ['Membre or', '2000 points atteints'], en: ['Gold member', 'Reached 2000 points'] },
    { id: 'points_5000', icon: 'diamond-outline', ar: ['نخبة بلاتينية', 'وصلت 5000 نقطة'], fr: ['Élite platine', '5000 points atteints'], en: ['Platinum elite', 'Reached 5000 points'] },
  ];

  const earnedBadges = [
    'first_login',
    milestones.first_chat ? 'first_chat' : null,
    milestones.first_scan ? 'first_scan' : null,
    hasOrdered ? 'first_purchase' : null,
    points >= 500 ? 'points_500' : null,
    points >= 1000 ? 'points_1000' : null,
    points >= 2000 ? 'points_2000' : null,
    points >= 5000 ? 'points_5000' : null,
  ].filter(Boolean);

  /* Picks the right language column, falling back to English. */
  const pickLang = (obj) => obj[language] || obj.en;

  const rtlText = { textAlign: isRTL ? 'right' : 'left' };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{t('rewards.title')}</Text>
        <Text style={styles.headerSub}>{t('rewards.subtitle')}</Text>
      </View>

      {/* Points card */}
      <View style={[styles.pointsCard, { backgroundColor: currentLevel.color }]}>
        <View style={styles.levelIcon}>
          <Ionicons name={currentLevel.icon} size={32} color="#FFFFFF" />
        </View>
        <Text style={styles.levelName}>{currentLevel.name}</Text>
        <Text style={styles.pointsValue}>{points}</Text>
        <Text style={styles.pointsLabel}>{t('rewards.totalPoints')}</Text>

        <View style={styles.progressBar}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.min(progressPercent, 100)}%` },
            ]}
          />
        </View>

        <Text style={styles.progressLabel}>
          {nextLevel
            ? t('rewards.pointsTo', {
                points: nextLevel.min - points,
                level: nextLevel.name,
              })
            : t('rewards.maxLevel')}
        </Text>
      </View>

      {/* How to earn */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, rtlText]}>
          {t('rewards.howToEarn')}
        </Text>
        {EARN_ACTIONS.map((item, i) => (
          <View key={i} style={styles.earnRow}>
            <View style={styles.earnIcon}>
              <Ionicons name={item.icon} size={18} color="#1D9E75" />
            </View>
            <Text style={[styles.earnAction, rtlText]}>
              {t(`rewards.${item.key}`)}
            </Text>
            <Text style={styles.earnPts}>
              +{item.pts} {t('common.points')}
            </Text>
          </View>
        ))}
      </View>

      {/* Rewards */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, rtlText]}>
          {t('rewards.availableRewards')}
        </Text>
        {REWARDS.map((reward, i) => {
          const unlocked = points >= reward.points;
          const [label, desc] = pickLang(REWARD_TEXT[reward.labelKey]);
          return (
            <View
              key={i}
              style={[styles.rewardCard, unlocked && styles.rewardCardUnlocked]}
            >
              <View style={[styles.rewardIcon, unlocked && styles.rewardIconUnlocked]}>
                <Ionicons
                  name={reward.icon}
                  size={22}
                  color={unlocked ? '#FFFFFF' : '#1D9E75'}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rewardLabel, rtlText]}>{label}</Text>
                <Text style={[styles.rewardDesc, rtlText]}>{desc}</Text>
              </View>
              <View
                style={[styles.rewardBadge, unlocked && styles.rewardBadgeUnlocked]}
              >
                <Text
                  style={[
                    styles.rewardBadgeText,
                    unlocked && styles.rewardBadgeTextUnlocked,
                  ]}
                >
                  {unlocked
                    ? t('rewards.unlocked')
                    : `${reward.points} ${t('common.points')}`}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {/* Badges */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, rtlText]}>
          {t('rewards.yourBadges')}
        </Text>
        <View style={styles.badgesGrid}>
          {BADGES.map(badge => {
            const earned = earnedBadges.includes(badge.id);
            const [label, desc] = pickLang(badge);
            return (
              <View
                key={badge.id}
                style={[styles.badgeCard, !earned && styles.badgeCardLocked]}
              >
                <View style={[styles.badgeIcon, !earned && styles.badgeIconLocked]}>
                  <Ionicons
                    name={badge.icon}
                    size={26}
                    color={earned ? '#1D9E75' : '#B0B7C3'}
                  />
                </View>
                <Text
                  style={[styles.badgeLabel, !earned && styles.badgeLabelLocked]}
                >
                  {label}
                </Text>
                <Text style={styles.badgeDesc}>{desc}</Text>
              </View>
            );
          })}
        </View>
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f8f8' },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { padding: 24, paddingTop: 60, backgroundColor: '#fff' },
  headerTitle: { fontSize: 24, fontWeight: '700', color: '#1a1a1a' },
  headerSub: { fontSize: 14, color: '#888', marginTop: 4 },
  pointsCard: { margin: 16, borderRadius: 20, padding: 24, alignItems: 'center' },
  levelIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  levelName: { fontSize: 14, color: 'rgba(255,255,255,0.85)', marginBottom: 8 },
  pointsValue: { fontSize: 56, fontWeight: '700', color: '#fff' },
  pointsLabel: { fontSize: 14, color: 'rgba(255,255,255,0.85)', marginBottom: 16 },
  progressBar: { width: '100%', height: 6, backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 3, marginBottom: 8 },
  progressFill: { height: 6, backgroundColor: '#fff', borderRadius: 3 },
  progressLabel: { fontSize: 12, color: 'rgba(255,255,255,0.9)', textAlign: 'center' },
  section: { backgroundColor: '#fff', margin: 16, marginTop: 0, marginBottom: 12, borderRadius: 16, padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#1a1a1a', marginBottom: 16 },
  earnRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: '#f0f0f0' },
  earnIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#E1F5EE', alignItems: 'center', justifyContent: 'center', marginEnd: 12 },
  earnAction: { flex: 1, fontSize: 14, color: '#444' },
  earnPts: { fontSize: 14, fontWeight: '700', color: '#1D9E75' },
  rewardCard: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#eee', marginBottom: 10, gap: 12 },
  rewardCardUnlocked: { borderColor: '#1D9E75', backgroundColor: '#E1F5EE' },
  rewardIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#E1F5EE', alignItems: 'center', justifyContent: 'center' },
  rewardIconUnlocked: { backgroundColor: '#1D9E75' },
  rewardLabel: { fontSize: 14, fontWeight: '600', color: '#1a1a1a', marginBottom: 2 },
  rewardDesc: { fontSize: 12, color: '#888' },
  rewardBadge: { backgroundColor: '#f0f0f0', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  rewardBadgeUnlocked: { backgroundColor: '#1D9E75' },
  rewardBadgeText: { fontSize: 11, color: '#888', fontWeight: '500' },
  rewardBadgeTextUnlocked: { color: '#fff' },
  badgesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badgeCard: { width: '47%', backgroundColor: '#f8f8f8', borderRadius: 12, padding: 14, alignItems: 'center' },
  badgeCardLocked: { opacity: 0.6 },
  badgeIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#E1F5EE', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  badgeIconLocked: { backgroundColor: '#EEF0F3' },
  badgeLabel: { fontSize: 12, fontWeight: '700', color: '#1a1a1a', textAlign: 'center', marginBottom: 4 },
  badgeLabelLocked: { color: '#aaa' },
  badgeDesc: { fontSize: 11, color: '#888', textAlign: 'center' },
});
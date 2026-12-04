import { Alert } from 'react-native';
import { supabase } from './supabase';

/*
 * Badges. Once earned, a badge is saved in loyalty.badges (an array of
 * ids) and stays even if a streak breaks or the user changes phone.
 * Badges give no points.
 */
export const BADGES = [
  { id: 'welcome', icon: 'hand-left-outline',
    ar: ['مرحبا بك', 'انضممت إلى شفاء'], fr: ['Bienvenue', 'Vous avez rejoint Shifa'], en: ['Welcome', 'Joined Shifa'] },
  { id: 'first_checkin', icon: 'calendar-outline',
    ar: ['أول تسجيل', 'أول تسجيل يومي'], fr: ['Premier check-in', 'Premier check-in quotidien'], en: ['First check-in', 'First daily check-in'] },
  { id: 'checkin_streak_7', icon: 'flame-outline',
    ar: ['7 أيام متتالية', 'تسجيل يومي 7 أيام متتالية'], fr: ['7 jours de suite', 'Check-in 7 jours de suite'], en: ['7-day streak', 'Checked in 7 days in a row'] },
  { id: 'quiz_streak_7', icon: 'school-outline',
    ar: ['بطل الأسئلة', 'سؤال اليوم 7 أيام متتالية'], fr: ['Champion du quiz', 'Quiz 7 jours de suite'], en: ['Quiz champion', 'Daily quiz 7 days in a row'] },
  { id: 'first_order', icon: 'bag-check-outline',
    ar: ['أول طلب', 'أول عملية شراء'], fr: ['Première commande', 'Premier achat'], en: ['First order', 'First purchase'] },
  { id: 'loyal_customer', icon: 'heart-outline',
    ar: ['زبون وفي', '3 طلبات'], fr: ['Client fidèle', '3 commandes'], en: ['Loyal customer', '3 orders'] },
  { id: 'first_scan', icon: 'camera-outline',
    ar: ['محلل الوجبات', 'حلّلت أول وجبة'], fr: ['Scanner de repas', 'Premier repas analysé'], en: ['Meal scanner', 'Scanned first meal'] },
  { id: 'first_chat', icon: 'chatbubbles-outline',
    ar: ['مستكشف', 'أول محادثة مع شفاء'], fr: ['Explorateur IA', 'Premier chat avec Shifa'], en: ['AI explorer', 'First chat with Shifa'] },
];

const BADGE_IDS = new Set(BADGES.map((b) => b.id));

// Badges known to be saved, so repeated actions (every chat message)
// do not re-check the database.
const knownBadges = new Set();

// Not announced: every user has it from the start.
const SILENT_BADGES = new Set(['welcome']);

const NEW_BADGE_TITLE = {
  ar: 'وسام جديد!',
  fr: 'Nouveau badge !',
  en: 'New badge!',
};

const dateKey = (date) => {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

/* Days in a row ending today (or yesterday, if today is not done yet). */
export function countStreak(dates) {
  const set = new Set((dates || []).map((d) => String(d).slice(0, 10)));
  if (!set.size) return 0;

  const cursor = new Date();
  if (!set.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);

  let count = 0;
  while (set.has(dateKey(cursor))) {
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

const parseBadges = (value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }
  return [];
};

/*
 * Works out which badges the user has now, saves any new ones and
 * returns { badges, newBadges }.
 *   checkinDates: check-in dates if the caller has them (the dashboard
 *                 graph). Without them, check-in badges are not re-checked.
 *   extra:        badges earned by an action that leaves no row
 *                 (first_chat, first_scan).
 */
export async function syncBadges({ checkinDates = null, extra = [] } = {}) {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) return { badges: [], newBadges: [] };

    const [{ data: row }, { count: orderCount }, { data: quizRows }] =
      await Promise.all([
        supabase.from('loyalty').select('id, badges').eq('id', userId).maybeSingle(),
        supabase
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId),
        supabase
          .from('quiz_answers')
          .select('answer_date')
          .eq('user_id', userId)
          .order('answer_date', { ascending: false })
          .limit(60),
      ]);

    const saved = parseBadges(row?.badges).filter((id) => BADGE_IDS.has(id));
    const earned = new Set(saved);

    earned.add('welcome');
    extra.forEach((id) => BADGE_IDS.has(id) && earned.add(id));

    if ((orderCount || 0) >= 1) earned.add('first_order');
    if ((orderCount || 0) >= 3) earned.add('loyal_customer');

    const quizDates = (quizRows || []).map((r) => r.answer_date);
    if (countStreak(quizDates) >= 7) earned.add('quiz_streak_7');

    if (checkinDates) {
      if (checkinDates.length > 0) earned.add('first_checkin');
      if (countStreak(checkinDates) >= 7) earned.add('checkin_streak_7');
    }

    const badges = BADGES.map((b) => b.id).filter((id) => earned.has(id));
    const newBadges = badges.filter((id) => !saved.includes(id));
    badges.forEach((id) => knownBadges.add(id));

    if (newBadges.length) {
      if (row) {
        await supabase.from('loyalty').update({ badges }).eq('id', userId);
      } else {
        await supabase.from('loyalty').insert({ id: userId, points: 0, badges });
      }
    }

    return { badges, newBadges };
  } catch (error) {
    console.log('BADGES ERROR:', error);
    return { badges: [], newBadges: [] };
  }
}

/* The badge's [title, description] in the app language. */
export function badgeText(badge, language) {
  return badge[language] || badge.en;
}

/* Shows "New badge!" for badges just earned (not the welcome badge). */
export function announceNewBadges(newBadges, language) {
  const shown = (newBadges || []).filter((id) => !SILENT_BADGES.has(id));
  if (!shown.length) return;

  const lines = shown
    .map((id) => BADGES.find((b) => b.id === id))
    .filter(Boolean)
    .map((badge) => {
      const [title, desc] = badgeText(badge, language);
      return `${title} — ${desc}`;
    });

  Alert.alert(NEW_BADGE_TITLE[language] || NEW_BADGE_TITLE.en, lines.join('\n'));
}

/* Shortcut for one-off actions: sync, then announce what is new. */
export async function earnBadge(id, language) {
  if (knownBadges.has(id)) return;
  const { newBadges } = await syncBadges({ extra: [id] });
  announceNewBadges(newBadges, language);
}

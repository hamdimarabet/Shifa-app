import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

/*
 * Loyalty points are earned in four ways only:
 *   - buying: 100 points per item (OrderFormScreen)
 *   - the daily check-in: 2 points, first check-in of the day
 *     (the backend /checkin answer says whether it was the first)
 *   - the daily quiz: 2 points (one question a day)
 *   - using the app: 5 points once a day, after 15 minutes in the app
 */
export const CHECKIN_POINTS = 2;
export const QUIZ_POINTS = 2;
export const APP_TIME_POINTS = 5;
export const APP_TIME_MINUTES = 15;

const APP_TIME_MS = APP_TIME_MINUTES * 60 * 1000;
const TICK_MS = 30 * 1000;

const todayKey = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
};

/* Adds points to the user's loyalty row, creating it if missing. */
export async function addLoyaltyPoints(userId, points) {
  if (!userId || !points) return;

  try {
    const { data: row } = await supabase
      .from('loyalty')
      .select('points')
      .eq('id', userId)
      .maybeSingle();

    await supabase.from('loyalty').upsert({
      id: userId,
      points: (row?.points || 0) + points,
    });
  } catch (error) {
    console.log('ADD LOYALTY POINTS ERROR:', error);
  }
}

/*
 * Counts the time the app is open (in the foreground) each day. Once
 * the day's total reaches APP_TIME_MINUTES, gives APP_TIME_POINTS, once
 * a day. Call once from the app root; returns a cleanup function.
 */
export function startAppTimeTracking() {
  let activeSince = AppState.currentState === 'active' ? Date.now() : null;
  let queue = Promise.resolve();

  // Adds the time since the last flush to today's total.
  const flush = (stillActive) => {
    queue = queue
      .then(async () => {
        if (activeSince === null) return;

        const now = Date.now();
        const elapsed = now - activeSince;
        activeSince = stillActive ? now : null;

        const {
          data: { session },
        } = await supabase.auth.getSession();
        const userId = session?.user?.id;
        if (!userId) return;

        const storageKey = `appTimePoints:${userId}:${todayKey()}`;
        const saved = JSON.parse((await AsyncStorage.getItem(storageKey)) || '{}');
        const total = (saved.ms || 0) + elapsed;
        const reached = !saved.awarded && total >= APP_TIME_MS;

        // Save before awarding, so the points can't be given twice.
        await AsyncStorage.setItem(
          storageKey,
          JSON.stringify({ ms: total, awarded: saved.awarded || reached })
        );

        if (reached) {
          await addLoyaltyPoints(userId, APP_TIME_POINTS);
        }
      })
      .catch((error) => console.log('APP TIME POINTS ERROR:', error));
  };

  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      if (activeSince === null) activeSince = Date.now();
    } else {
      flush(false);
    }
  });

  const timer = setInterval(() => {
    if (activeSince !== null) flush(true);
  }, TICK_MS);

  return () => {
    clearInterval(timer);
    subscription.remove();
    flush(false);
  };
}

/*
 * Badge milestones that leave no row in the database (first chat,
 * first meal scan) are remembered on the phone, per user.
 */
const milestonesKey = (userId) => `badgeMilestones:${userId}`;

export async function markMilestone(name) {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) return;

    const key = milestonesKey(userId);
    const saved = JSON.parse((await AsyncStorage.getItem(key)) || '{}');
    if (saved[name]) return;
    await AsyncStorage.setItem(key, JSON.stringify({ ...saved, [name]: Date.now() }));
  } catch (error) {
    console.log('MILESTONE ERROR:', error);
  }
}

export async function getMilestones(userId) {
  try {
    return JSON.parse((await AsyncStorage.getItem(milestonesKey(userId))) || '{}');
  } catch (error) {
    return {};
  }
}

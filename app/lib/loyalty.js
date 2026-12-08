import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

/*
 * Loyalty points are earned in four ways only:
 *   - buying: 100 points per item, added by Supabase once the order is delivered
 *   - the daily check-in: 2 points, first check-in of the day
 *     (the backend /checkin answer says whether it was the first)
 *   - the daily quiz: 2 points (one question a day)
 *   - using the app: 5 points once a day, after 15 minutes in the app
 */
export const ORDER_POINTS_PER_ITEM = 100;
export const CHECKIN_POINTS = 2;
export const QUIZ_POINTS = 2;
export const APP_TIME_POINTS = 5;
export const APP_TIME_MINUTES = 15;

/* Levels (also shown on the Rewards page). */
export const LEVELS = [
  { name: 'Bronze', min: 0, max: 999, color: '#CD7F32', icon: 'medal' },
  { name: 'Silver', min: 1000, max: 1999, color: '#C0C0C0', icon: 'medal' },
  { name: 'Gold', min: 2000, max: 4999, color: '#FFD700', icon: 'trophy' },
  { name: 'Platinum', min: 5000, max: 99999, color: '#1D9E75', icon: 'diamond' },
];

/* Current level, next level and progress for a points total. */
export function getLevelProgress(points) {
  const total = Number(points) || 0;
  const current =
    [...LEVELS].reverse().find((level) => total >= level.min) || LEVELS[0];
  const next = LEVELS[LEVELS.indexOf(current) + 1] || null;

  return {
    points: total,
    current_level: current.name,
    next_level: next ? next.name : null,
    points_to_next_level: next ? Math.max(next.min - total, 0) : 0,
    progress_percent: next
      ? Math.min(100, Math.round(((total - current.min) / (next.min - current.min)) * 100))
      : 100,
  };
}

const APP_TIME_MS = APP_TIME_MINUTES * 60 * 1000;
const TICK_MS = 30 * 1000;

const todayKey = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
};

/*
 * Daily points (check-in, quiz, time in the app). The Supabase function
 * earn_daily_points decides the amount and gives each reason at most once
 * a day. Returns the points given (0 if already given today).
 * Purchase points are added by Supabase when an order is delivered.
 */
export async function earnDailyPoints(reason) {
  try {
    const { data, error } = await supabase.rpc('earn_daily_points', { p_reason: reason });
    if (error) throw error;
    return data || 0;
  } catch (error) {
    console.log('EARN POINTS ERROR:', error);
    return 0;
  }
}

/*
 * Rewards a customer can spend points on at checkout. Same costs as the
 * Rewards page. The order form deducts the cost when the order is placed.
 */
export const REDEEM_REWARDS = [
  { key: 'rewardDelivery', points: 200 },
  { key: 'rewardDiscount', points: 500 },
  { key: 'rewardFree', points: 1000 },
  { key: 'rewardVip', points: 2000 },
];

export const VIP_DISCOUNT_MAX = 200;

/*
 * How much a reward takes off the cart total (TND).
 * - free delivery: no delivery fee is charged in the app, so 0 off here;
 *   the shop sees the reward in the order notes.
 * - 10%: 10% of the total.
 * - free product: one unit of the cheapest item in the cart.
 * - VIP: up to VIP_DISCOUNT_MAX off.
 */
export function rewardDiscount(key, cart, total) {
  let off = 0;
  if (key === 'rewardDiscount') off = total * 0.1;
  else if (key === 'rewardFree') {
    const prices = cart.map((i) => Number(i.price) || 0).filter((p) => p > 0);
    off = prices.length ? Math.min(...prices) : 0;
  } else if (key === 'rewardVip') off = VIP_DISCOUNT_MAX;
  off = Math.min(off, total);
  return Math.round(off * 100) / 100;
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
          await earnDailyPoints('app_time');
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


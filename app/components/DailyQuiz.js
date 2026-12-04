import { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, Modal,
  StyleSheet, ActivityIndicator
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { addLoyaltyPoints, QUIZ_POINTS } from '../lib/loyalty';
import { syncBadges, announceNewBadges } from '../lib/badges';
import { useLanguage } from '../context/LanguageContext';

/*
 * One wellness question per day. Answering correctly awards points.
 *
 * The "already played today" state is derived from the quiz_answers
 * table rather than device storage, so it survives reinstalls and
 * cannot be reset by clearing the app.
 *
 * Questions live in this file for now. If the client later wants to
 * write their own, move them to a Supabase table the same way the
 * blog articles work.
 */


const QUESTIONS = [
  {
    id: 'q1',
    ar: { q: 'قداش من كوب ماء ينصح بشربهم في اليوم؟', a: ['2 إلى 3', '6 إلى 8', '12 إلى 15'] },
    fr: { q: "Combien de verres d'eau par jour sont recommandés ?", a: ['2 à 3', '6 à 8', '12 à 15'] },
    en: { q: 'How many glasses of water a day are recommended?', a: ['2 to 3', '6 to 8', '12 to 15'] },
    correct: 1,
  },
  {
    id: 'q2',
    ar: { q: 'شنوة أحسن وقت لتناول Slim Night؟', a: ['الصباح', 'قبل النوم بـ30 دقيقة', 'مع الغداء'] },
    fr: { q: 'Quel est le meilleur moment pour prendre Slim Night ?', a: ['Le matin', '30 min avant le coucher', 'Au déjeuner'] },
    en: { q: 'When is the best time to take Slim Night?', a: ['Morning', '30 min before sleep', 'With lunch'] },
    correct: 1,
  },
  {
    id: 'q3',
    ar: { q: 'قداش ساعة نوم يحتاج البالغ في الليلة؟', a: ['4 إلى 5', '7 إلى 9', '10 إلى 12'] },
    fr: { q: 'Combien d’heures de sommeil un adulte a-t-il besoin ?', a: ['4 à 5', '7 à 9', '10 à 12'] },
    en: { q: 'How many hours of sleep does an adult need?', a: ['4 to 5', '7 to 9', '10 to 12'] },
    correct: 1,
  },
  {
    id: 'q4',
    ar: { q: 'أي منتج شفاء يساعد على الهضم والانتفاخ؟', a: ['Slim Day', 'Colon Detox', 'Blood Detox'] },
    fr: { q: 'Quel produit Shifa aide la digestion et les ballonnements ?', a: ['Slim Day', 'Colon Detox', 'Blood Detox'] },
    en: { q: 'Which Shifa product supports digestion and bloating?', a: ['Slim Day', 'Colon Detox', 'Blood Detox'] },
    correct: 1,
  },
  {
    id: 'q5',
    ar: { q: 'شنوة يساعد أكثر على الشبع في الوجبة؟', a: ['البروتين', 'السكريات', 'المشروبات الغازية'] },
    fr: { q: "Qu'est-ce qui rassasie le plus dans un repas ?", a: ['Les protéines', 'Le sucre', 'Les sodas'] },
    en: { q: 'What keeps you full the longest in a meal?', a: ['Protein', 'Sugar', 'Soft drinks'] },
    correct: 0,
  },
  {
    id: 'q6',
    ar: { q: 'قداش دقيقة مشي في اليوم تعطي فايدة صحية واضحة؟', a: ['5 دقائق', '30 دقيقة', 'ساعتين'] },
    fr: { q: 'Combien de minutes de marche par jour apportent un vrai bénéfice ?', a: ['5 minutes', '30 minutes', '2 heures'] },
    en: { q: 'How many minutes of daily walking gives a clear benefit?', a: ['5 minutes', '30 minutes', '2 hours'] },
    correct: 1,
  },
  {
    id: 'q7',
    ar: { q: 'أي منتج شفاء يدعم الكبد والتنقية؟', a: ['Liver Detox', 'Slim Night', 'Slim Day'] },
    fr: { q: 'Quel produit Shifa soutient le foie et la détox ?', a: ['Liver Detox', 'Slim Night', 'Slim Day'] },
    en: { q: 'Which Shifa product supports the liver and detox?', a: ['Liver Detox', 'Slim Night', 'Slim Day'] },
    correct: 0,
  },
];

/* Same question for everyone on a given day, rotating through the list. */
export function questionForToday() {
  const daysSinceEpoch = Math.floor(Date.now() / 86400000);
  return QUESTIONS[daysSinceEpoch % QUESTIONS.length];
}

function todayKey() {
  return new Date().toISOString().split('T')[0];
}

/* True when the signed-in user already answered today's question. */
export async function hasAnsweredQuizToday() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return true;

  const { data } = await supabase
    .from('quiz_answers')
    .select('answer_date')
    .eq('user_id', user.id)
    .eq('answer_date', todayKey())
    .limit(1);

  return (data || []).length > 0;
}

/*
 * Records the answer to today's question and gives QUIZ_POINTS
 * (one question a day). Returns { isCorrect, points }.
 */
export async function saveQuizAnswer(index) {
  const question = questionForToday();
  const isCorrect = index === question.correct;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { isCorrect, points: 0 };

  if (await hasAnsweredQuizToday()) return { isCorrect, points: 0 };

  const { error } = await supabase.from('quiz_answers').insert({
    user_id: user.id,
    question_id: question.id,
    answer_date: todayKey(),
    was_correct: isCorrect,
    points_earned: QUIZ_POINTS,
  });
  if (error) return { isCorrect, points: 0 };

  await addLoyaltyPoints(user.id, QUIZ_POINTS);
  return { isCorrect, points: QUIZ_POINTS };
}

export default function DailyQuiz() {
  const { t, isRTL, language } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [playedToday, setPlayedToday] = useState(false);
  const [streak, setStreak] = useState(0);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);

  const question = questionForToday();
  const localized = question[language] || question.en;
  const today = new Date().toISOString().split('T')[0];

  useEffect(() => {
    checkToday();
  }, []);

  const checkToday = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }

      const { data } = await supabase
        .from('quiz_answers')
        .select('answer_date')
        .eq('user_id', user.id)
        .order('answer_date', { ascending: false })
        .limit(30);

      const dates = (data || []).map(r => r.answer_date);
      setPlayedToday(dates.includes(today));
      setStreak(countStreak(dates));
    } catch (error) {
      console.log('QUIZ CHECK ERROR:', error);
    } finally {
      setLoading(false);
    }
  };

  /* Counts consecutive days ending today or yesterday. */
  const countStreak = (dates) => {
    if (!dates.length) return 0;

    const set = new Set(dates);
    let count = 0;
    const cursor = new Date();

    // Allow the streak to survive until the end of today.
    if (!set.has(cursor.toISOString().split('T')[0])) {
      cursor.setDate(cursor.getDate() - 1);
    }

    while (set.has(cursor.toISOString().split('T')[0])) {
      count += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    return count;
  };

  const answer = async (index) => {
    if (selected !== null || saving) return;

    setSelected(index);
    setSaving(true);

    const isCorrect = index === question.correct;

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // One answer and one set of points a day, even across devices.
      const { data: answeredToday } = await supabase
        .from('quiz_answers')
        .select('answer_date')
        .eq('user_id', user.id)
        .eq('answer_date', today)
        .limit(1);
      if ((answeredToday || []).length > 0) {
        setPlayedToday(true);
        return;
      }

      const { error: answerError } = await supabase.from('quiz_answers').insert({
        user_id: user.id,
        question_id: question.id,
        answer_date: today,
        was_correct: isCorrect,
        points_earned: QUIZ_POINTS,
      });

      // Points only when the answer was recorded (once a day).
      if (!answerError) {
        await addLoyaltyPoints(user.id, QUIZ_POINTS);
      }

      setPlayedToday(true);
      setStreak(prev => prev + 1);

      // Quiz streak badge, announced after the result is shown.
      syncBadges().then(({ newBadges }) =>
        setTimeout(() => announceNewBadges(newBadges, language), 1200)
      );
    } catch (error) {
      console.log('QUIZ ANSWER ERROR:', error);
    } finally {
      setSaving(false);
    }
  };

  const closeModal = () => {
    setOpen(false);
    setSelected(null);
  };

  if (loading) return null;

  const rtlText = { textAlign: isRTL ? 'right' : 'left' };
  const answered = selected !== null;
  const isCorrect = selected === question.correct;

  return (
    <>
      <TouchableOpacity
        style={[styles.card, playedToday && styles.cardDone]}
        onPress={() => !playedToday && setOpen(true)}
        activeOpacity={playedToday ? 1 : 0.85}
      >
        <View style={styles.iconBox}>
          <Ionicons
            name={playedToday ? 'checkmark-circle' : 'help-circle-outline'}
            size={24}
            color={GREEN}
          />
        </View>

        <View style={{ flex: 1 }}>
          <Text style={[styles.title, rtlText]}>{t('quiz.title')}</Text>
          <Text style={[styles.subtitle, rtlText]}>
            {playedToday ? t('quiz.comeBackTomorrow') : t('quiz.subtitle')}
          </Text>
          {streak > 1 ? (
            <View style={styles.streakRow}>
              <Ionicons name="flame" size={13} color="#F59E0B" />
              <Text style={styles.streak}>
                {t('quiz.streak', { days: streak })}
              </Text>
            </View>
          ) : null}
        </View>

        {!playedToday ? (
          <View style={styles.playBtn}>
            <Text style={styles.playBtnText}>{t('quiz.play')}</Text>
          </View>
        ) : null}
      </TouchableOpacity>

      <Modal
        visible={open}
        animationType="slide"
        transparent
        onRequestClose={closeModal}
      >
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{t('quiz.title')}</Text>
              <TouchableOpacity onPress={closeModal}>
                <Text style={styles.close}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.question, rtlText]}>{localized.q}</Text>

            {localized.a.map((option, index) => {
              const isThis = selected === index;
              const isRight = index === question.correct;

              let optionStyle = styles.option;
              if (answered && isRight) optionStyle = styles.optionCorrect;
              else if (answered && isThis) optionStyle = styles.optionWrong;

              return (
                <TouchableOpacity
                  key={index}
                  style={optionStyle}
                  onPress={() => answer(index)}
                  disabled={answered}
                >
                  <Text
                    style={[
                      styles.optionText,
                      answered && isRight && styles.optionTextCorrect,
                      answered && isThis && !isRight && styles.optionTextWrong,
                    ]}
                  >
                    {option}
                  </Text>
                  {answered && isRight ? (
                    <Text style={styles.optionMark}>✓</Text>
                  ) : null}
                </TouchableOpacity>
              );
            })}

            {answered ? (
              <View
                style={[
                  styles.resultBox,
                  isCorrect ? styles.resultCorrect : styles.resultWrong,
                ]}
              >
                <Text
                  style={[
                    styles.resultTitle,
                    { color: isCorrect ? '#1D9E75' : '#B45309' },
                  ]}
                >
                  {isCorrect ? t('quiz.correct') : t('quiz.wrong')}
                </Text>
                <Text style={styles.resultPoints}>
                  {t('quiz.pointsWon', { points: QUIZ_POINTS })}
                </Text>
              </View>
            ) : null}

            {saving ? (
              <ActivityIndicator color="#1D9E75" style={{ marginTop: 12 }} />
            ) : null}

            {answered && !saving ? (
              <TouchableOpacity style={styles.doneBtn} onPress={closeModal}>
                <Text style={styles.doneBtnText}>{t('quiz.close')}</Text>
              </TouchableOpacity>
            ) : null}

            <View style={{ height: 12 }} />
          </View>
        </View>
      </Modal>
    </>
  );
}

const GREEN = '#1D9E75';
const GREEN_LIGHT = '#E1F5EE';

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    gap: 12,
    borderWidth: 1.5,
    borderColor: GREEN,
  },
  cardDone: { borderColor: '#EFF1F4' },
  iconBox: {
    width: 44, height: 44, borderRadius: 14,
    backgroundColor: GREEN_LIGHT,
    alignItems: 'center', justifyContent: 'center',
  },
  icon: { fontSize: 22 },
  title: { fontSize: 15, fontWeight: '700', color: '#101828' },
  subtitle: { fontSize: 12, color: '#8A94A6', marginTop: 2 },
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  streak: { fontSize: 11, color: '#F59E0B', fontWeight: '700' },
  playBtn: { backgroundColor: GREEN, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  playBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },

  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 24, maxHeight: '85%',
  },
  sheetHeader: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 16,
  },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: '#101828' },
  close: { fontSize: 18, color: '#8A94A6' },

  question: { fontSize: 17, fontWeight: '600', color: '#101828', lineHeight: 26, marginBottom: 20 },

  option: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderWidth: 1.5, borderColor: '#EFF1F4', borderRadius: 14,
    padding: 16, marginBottom: 10,
  },
  optionCorrect: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderWidth: 1.5, borderColor: GREEN, backgroundColor: GREEN_LIGHT,
    borderRadius: 14, padding: 16, marginBottom: 10,
  },
  optionWrong: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderWidth: 1.5, borderColor: '#EF4444', backgroundColor: '#FEE2E2',
    borderRadius: 14, padding: 16, marginBottom: 10,
  },
  optionText: { fontSize: 15, color: '#344054', flex: 1 },
  optionTextCorrect: { color: GREEN, fontWeight: '700' },
  optionTextWrong: { color: '#B91C1C', fontWeight: '600' },
  optionMark: { fontSize: 16, fontWeight: '700', color: GREEN },

  resultBox: { borderRadius: 14, padding: 14, marginTop: 6 },
  resultCorrect: { backgroundColor: GREEN_LIGHT },
  resultWrong: { backgroundColor: '#FFF7E6' },
  resultTitle: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  resultPoints: { fontSize: 13, color: '#475467' },

  doneBtn: {
    backgroundColor: GREEN, paddingVertical: 15,
    borderRadius: 14, alignItems: 'center', marginTop: 16,
  },
  doneBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
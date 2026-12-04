import { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, TextInput,
  Modal, Alert
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { addLoyaltyPoints, CHECKIN_POINTS } from '../../lib/loyalty';
import { useLanguage } from '../../context/LanguageContext';

const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '');

/* Mood emojis are the stored values; only their labels are translated. */
const MOODS = [
  { emoji: '😔', key: 'moodSad' },
  { emoji: '😐', key: 'moodOkay' },
  { emoji: '🙂', key: 'moodGood' },
  { emoji: '😊', key: 'moodGreat' },
  { emoji: '🤩', key: 'moodAmazing' },
];

const DATE_LOCALE = { ar: 'ar-TN', fr: 'fr-FR', en: 'en-US' };

export default function JournalScreen() {
  const { t, isRTL, language } = useLanguage();

  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [todayEntry, setTodayEntry] = useState(null);
  const [form, setForm] = useState({
    weight: '',
    water_glasses: '',
    sleep_hours: '',
    mood: '',
    notes: '',
  });

  useEffect(() => {
    fetchEntries();
  }, []);

  const fetchEntries = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data } = await supabase
        .from('health_journal')
        .select('*')
        .eq('user_id', user.id)
        .order('date', { ascending: false })
        .limit(30);

      setEntries(data || []);

      const today = new Date().toISOString().split('T')[0];
      const todayLog = (data || []).find(e => e.date === today);
      setTodayEntry(todayLog || null);

      if (todayLog) {
        setForm({
          weight: String(todayLog.weight || ''),
          water_glasses: String(todayLog.water_glasses || ''),
          sleep_hours: String(todayLog.sleep_hours || ''),
          mood: todayLog.mood || '',
          notes: todayLog.notes || '',
        });
      }
    } catch (error) {
      console.log('JOURNAL FETCH ERROR:', error);
    } finally {
      setLoading(false);
    }
  };

  const saveEntry = async () => {
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const today = new Date().toISOString().split('T')[0];

      const entryData = {
        user_id: user.id,
        date: today,
        weight: parseFloat(form.weight) || null,
        water_glasses: parseInt(form.water_glasses, 10) || null,
        sleep_hours: parseFloat(form.sleep_hours) || null,
        mood: form.mood || null,
        notes: form.notes || null,
      };

      if (todayEntry) {
        await supabase.from('health_journal').update(entryData).eq('id', todayEntry.id);
      } else {
        await supabase.from('health_journal').insert(entryData);
      }

      /*
       * If the user logged a new weight here, keep the profile in sync
       * so the weight goal on Home and Profile stays accurate.
       * starting_weight is never touched.
       */
      const { data: profile } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (entryData.weight) {
        await supabase
          .from('user_profiles')
          .update({ weight: entryData.weight })
          .eq('id', user.id);
      }

      /* Send to the AI check-in for analysis. Failure here is not fatal. */
      let firstCheckinToday = false;
      try {
        const response = await fetch(`${API_URL}/checkin`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: user.id,
            meals_today: form.notes || 'Not specified',
            activity_today: 'Not specified',
            mood: form.mood || '',
            age: Number(profile?.age) || 0,
            weight: entryData.weight || Number(profile?.weight) || 0,
            height: Number(profile?.height) || 0,
            sex: profile?.sex || '',
            starting_weight: Number(profile?.starting_weight) || null,
            target_weight: Number(profile?.target_weight) || null,
            medical_conditions: profile?.medical_conditions || [],
            goals: Array.isArray(profile?.goals)
              ? profile.goals
              : profile?.goals ? [profile.goals] : [],
            language: profile?.language || language || 'ar',
            daily_steps: 0,
          }),
        });

        const raw = await response.text();
        if (response.ok) {
          const data = JSON.parse(raw);
          firstCheckinToday = data.first_checkin_today === true;
          const hint = data.current_checkin?.product_hint || data.product_hint;
          if (hint) {
            Alert.alert(`💊 ${t('journal.shifaRecommends')}`, hint);
          }
        }
      } catch (error) {
        console.log('CHECKIN API ERROR:', error);
      }

      /*
       * The journal goes through the same /checkin as the home check-in:
       * the day's first check-in from either screen gives the points.
       */
      if (firstCheckinToday) {
        await addLoyaltyPoints(user.id, CHECKIN_POINTS);
      }

      setModalVisible(false);
      await fetchEntries();

      Alert.alert(
        `✅ ${t('common.saved')}`,
        todayEntry ? t('journal.journalUpdated') : t('journal.journalSaved')
      );
    } catch (error) {
      console.log('JOURNAL SAVE ERROR:', error);
      Alert.alert(t('common.error'), t('common.tryAgain'));
    } finally {
      setSaving(false);
    }
  };

  const update = (key, val) => setForm(p => ({ ...p, [key]: val }));

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString(DATE_LOCALE[language] || 'en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  };

  const avgSleep = entries.length
    ? (entries.reduce((s, e) => s + (e.sleep_hours || 0), 0) / entries.length).toFixed(1)
    : 0;

  const avgWater = entries.length
    ? Math.round(entries.reduce((s, e) => s + (e.water_glasses || 0), 0) / entries.length)
    : 0;

  const weighed = entries.filter(e => e.weight);
  const avgWeight = weighed.length
    ? (weighed.reduce((s, e) => s + e.weight, 0) / weighed.length).toFixed(1)
    : null;

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1D9E75" />
      </View>
    );
  }

  const today = new Date().toISOString().split('T')[0];
  const rtlText = { textAlign: isRTL ? 'right' : 'left' };
  const kg = t('common.kg');

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, rtlText]}>{t('journal.title')}</Text>
            <Text style={[styles.headerSub, rtlText]}>{t('journal.trackDaily')}</Text>
          </View>
          <TouchableOpacity style={styles.logBtn} onPress={() => setModalVisible(true)}>
            <Text style={styles.logBtnText}>
              {todayEntry ? `✏️ ${t('journal.editToday')}` : `+ ${t('journal.logToday')}`}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Today card */}
        <TouchableOpacity style={styles.todayCard} onPress={() => setModalVisible(true)}>
          {todayEntry ? (
            <>
              <Text style={styles.todayTitle}>{t('journal.todayLog')} ✅</Text>
              <View style={styles.todayStats}>
                {todayEntry.weight ? (
                  <View style={styles.todayStat}>
                    <Text style={styles.todayStatEmoji}>⚖️</Text>
                    <Text style={styles.todayStatValue}>{todayEntry.weight} {kg}</Text>
                  </View>
                ) : null}
                {todayEntry.water_glasses ? (
                  <View style={styles.todayStat}>
                    <Text style={styles.todayStatEmoji}>💧</Text>
                    <Text style={styles.todayStatValue}>
                      {todayEntry.water_glasses} {t('journal.glasses')}
                    </Text>
                  </View>
                ) : null}
                {todayEntry.sleep_hours ? (
                  <View style={styles.todayStat}>
                    <Text style={styles.todayStatEmoji}>😴</Text>
                    <Text style={styles.todayStatValue}>
                      {todayEntry.sleep_hours} {t('journal.hours')}
                    </Text>
                  </View>
                ) : null}
                {todayEntry.mood ? (
                  <View style={styles.todayStat}>
                    <Text style={styles.todayStatEmoji}>{todayEntry.mood}</Text>
                    <Text style={styles.todayStatValue}>{t('journal.mood')}</Text>
                  </View>
                ) : null}
              </View>
              {todayEntry.notes ? (
                <Text style={[styles.todayNotes, rtlText]}>📝 {todayEntry.notes}</Text>
              ) : null}
            </>
          ) : (
            <View style={styles.emptyToday}>
              <Text style={styles.emptyTodayEmoji}>📋</Text>
              <Text style={styles.emptyTodayTitle}>{t('journal.logYourDay')}</Text>
              <Text style={styles.emptyTodaySub}>{t('journal.logYourDaySub')}</Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Averages */}
        {entries.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, rtlText]}>{t('journal.averages')}</Text>
            <View style={styles.avgRow}>
              <View style={styles.avgCard}>
                <Text style={styles.avgEmoji}>😴</Text>
                <Text style={styles.avgValue}>{avgSleep}</Text>
                <Text style={styles.avgLabel}>{t('journal.sleep')}</Text>
              </View>
              <View style={styles.avgCard}>
                <Text style={styles.avgEmoji}>💧</Text>
                <Text style={styles.avgValue}>{avgWater}</Text>
                <Text style={styles.avgLabel}>{t('journal.glasses')}</Text>
              </View>
              {avgWeight ? (
                <View style={styles.avgCard}>
                  <Text style={styles.avgEmoji}>⚖️</Text>
                  <Text style={styles.avgValue}>{avgWeight}</Text>
                  <Text style={styles.avgLabel}>{t('journal.weight')}</Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* History */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, rtlText]}>{t('journal.history')}</Text>

          {entries.length === 0 ? (
            <View style={styles.emptyHistory}>
              <Text style={styles.emptyHistoryEmoji}>📖</Text>
              <Text style={styles.emptyHistoryText}>{t('journal.noEntries')}</Text>
            </View>
          ) : entries.map(entry => (
            <View key={entry.id} style={styles.entryCard}>
              <View style={styles.entryHeader}>
                <Text style={styles.entryDate}>{formatDate(entry.date)}</Text>
                {entry.date === today ? (
                  <View style={styles.todayBadge}>
                    <Text style={styles.todayBadgeText}>{t('journal.today')}</Text>
                  </View>
                ) : null}
                {entry.mood ? <Text style={styles.entryMood}>{entry.mood}</Text> : null}
              </View>

              <View style={styles.entryStats}>
                {entry.weight ? (
                  <Text style={styles.entryStat}>⚖️ {entry.weight} {kg}</Text>
                ) : null}
                {entry.water_glasses ? (
                  <Text style={styles.entryStat}>
                    💧 {entry.water_glasses} {t('journal.glasses')}
                  </Text>
                ) : null}
                {entry.sleep_hours ? (
                  <Text style={styles.entryStat}>
                    😴 {entry.sleep_hours} {t('journal.hours')}
                  </Text>
                ) : null}
              </View>

              {entry.notes ? (
                <Text style={[styles.entryNotes, rtlText]}>{entry.notes}</Text>
              ) : null}
            </View>
          ))}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Log modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {todayEntry ? t('journal.editToday') : t('journal.logToday')}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.inputLabel, rtlText]}>
                ⚖️ {t('journal.weight')} ({kg})
              </Text>
              <TextInput
                style={[styles.input, rtlText]}
                placeholder="72.5"
                placeholderTextColor="#ccc"
                value={form.weight}
                onChangeText={v => update('weight', v)}
                keyboardType="numeric"
              />

              <Text style={[styles.inputLabel, rtlText]}>
                💧 {t('journal.water')} ({t('journal.glasses')})
              </Text>
              <TextInput
                style={[styles.input, rtlText]}
                placeholder="8"
                placeholderTextColor="#ccc"
                value={form.water_glasses}
                onChangeText={v => update('water_glasses', v)}
                keyboardType="numeric"
              />

              <Text style={[styles.inputLabel, rtlText]}>
                😴 {t('journal.sleep')} ({t('journal.hours')})
              </Text>
              <TextInput
                style={[styles.input, rtlText]}
                placeholder="7.5"
                placeholderTextColor="#ccc"
                value={form.sleep_hours}
                onChangeText={v => update('sleep_hours', v)}
                keyboardType="numeric"
              />

              <Text style={[styles.inputLabel, rtlText]}>
                😊 {t('journal.mood')}
              </Text>
              <View style={styles.moodRow}>
                {MOODS.map(mood => (
                  <TouchableOpacity
                    key={mood.emoji}
                    style={[
                      styles.moodBtn,
                      form.mood === mood.emoji && styles.moodBtnActive,
                    ]}
                    onPress={() => update('mood', mood.emoji)}
                  >
                    <Text style={styles.moodEmoji}>{mood.emoji}</Text>
                    <Text style={styles.moodLabel} numberOfLines={1}>
                      {t(`journal.${mood.key}`)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.inputLabel, rtlText]}>
                📝 {t('journal.notes')}
              </Text>
              <TextInput
                style={[styles.input, styles.inputMultiline, rtlText]}
                placeholder={t('journal.notesPlaceholder')}
                placeholderTextColor="#ccc"
                value={form.notes}
                onChangeText={v => update('notes', v)}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />

              <TouchableOpacity
                style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
                onPress={saveEntry}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveBtnText}>
                    {todayEntry ? t('journal.updateJournal') : t('journal.saveJournal')}
                  </Text>
                )}
              </TouchableOpacity>

              <View style={{ height: 20 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f8f8' },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 24, paddingTop: 60, backgroundColor: '#fff', gap: 10 },
  headerTitle: { fontSize: 24, fontWeight: '700', color: '#1a1a1a' },
  headerSub: { fontSize: 14, color: '#888', marginTop: 4 },
  logBtn: { backgroundColor: '#1D9E75', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  logBtnText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  todayCard: { margin: 16, backgroundColor: '#1D9E75', borderRadius: 20, padding: 20 },
  todayTitle: { fontSize: 15, fontWeight: '600', color: '#fff', marginBottom: 14 },
  todayStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  todayStat: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 12, padding: 10, minWidth: 72 },
  todayStatEmoji: { fontSize: 20, marginBottom: 4 },
  todayStatValue: { fontSize: 12, color: '#fff', fontWeight: '500' },
  todayNotes: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 12, fontStyle: 'italic' },
  emptyToday: { alignItems: 'center', padding: 8 },
  emptyTodayEmoji: { fontSize: 40, marginBottom: 10 },
  emptyTodayTitle: { fontSize: 17, fontWeight: '700', color: '#fff', marginBottom: 6 },
  emptyTodaySub: { fontSize: 13, color: 'rgba(255,255,255,0.85)', textAlign: 'center' },
  section: { backgroundColor: '#fff', margin: 16, marginTop: 0, marginBottom: 12, borderRadius: 16, padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#1a1a1a', marginBottom: 14 },
  avgRow: { flexDirection: 'row', gap: 10 },
  avgCard: { flex: 1, backgroundColor: '#f8f8f8', borderRadius: 12, padding: 14, alignItems: 'center' },
  avgEmoji: { fontSize: 24, marginBottom: 6 },
  avgValue: { fontSize: 18, fontWeight: '700', color: '#1D9E75', marginBottom: 2 },
  avgLabel: { fontSize: 11, color: '#888', textAlign: 'center' },
  emptyHistory: { alignItems: 'center', padding: 24 },
  emptyHistoryEmoji: { fontSize: 40, marginBottom: 10 },
  emptyHistoryText: { fontSize: 14, color: '#888', textAlign: 'center' },
  entryCard: { borderWidth: 0.5, borderColor: '#eee', borderRadius: 12, padding: 14, marginBottom: 10 },
  entryHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  entryDate: { fontSize: 13, fontWeight: '600', color: '#1a1a1a', flex: 1 },
  todayBadge: { backgroundColor: '#E1F5EE', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  todayBadgeText: { fontSize: 11, color: '#1D9E75', fontWeight: '600' },
  entryMood: { fontSize: 20 },
  entryStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 6 },
  entryStat: { fontSize: 13, color: '#444' },
  entryNotes: { fontSize: 12, color: '#888', fontStyle: 'italic', marginTop: 4 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '92%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#1a1a1a' },
  modalClose: { fontSize: 18, color: '#888' },
  inputLabel: { fontSize: 13, fontWeight: '600', color: '#444', marginBottom: 8, marginTop: 12 },
  input: { borderWidth: 1, borderColor: '#eee', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 15, color: '#1a1a1a' },
  inputMultiline: { height: 80, paddingTop: 12 },
  moodRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, gap: 4 },
  moodBtn: { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, borderRadius: 12, borderWidth: 1.5, borderColor: '#eee', flex: 1 },
  moodBtnActive: { borderColor: '#1D9E75', backgroundColor: '#E1F5EE' },
  moodEmoji: { fontSize: 22, marginBottom: 4 },
  moodLabel: { fontSize: 9, color: '#888' },
  saveBtn: { backgroundColor: '#1D9E75', paddingVertical: 16, borderRadius: 12, alignItems: 'center', marginTop: 16 },
  saveBtnDisabled: { backgroundColor: '#ccc' },
  saveBtnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
});
import { useEffect, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import { LANGUAGES } from '../../lib/i18n';

const GREEN = '#00A77B';
const GREEN_LIGHT = '#E1F5EE';

/* Backend values — never translated, only their labels are. */
const GOAL_IDS = ['weight_loss', 'muscle_gain', 'general_wellness'];
const GOAL_ICON = { weight_loss: 'flame-outline', muscle_gain: 'barbell-outline', general_wellness: 'leaf-outline' };

const CONDITION_IDS = ['pregnancy', 'breastfeeding', 'hypertension', 'diabetes'];
const CONDITION_ICON = {
  pregnancy: 'woman-outline',
  breastfeeding: 'heart-circle-outline',
  hypertension: 'pulse-outline',
  diabetes: 'water-outline',
};

function normalizeGoals(goals) {
  if (Array.isArray(goals)) return goals.filter(Boolean);
  if (goals) return [goals];
  return [];
}

function clampPercent(value) {
  return Math.max(0, Math.min(Number(value) || 0, 100));
}

/* Card heading: tinted icon followed by the title. */
function CardTitle({ icon, text, isRTL }) {
  return (
    <View style={[styles.cardTitleRow, isRTL && { flexDirection: 'row-reverse' }]}>
      <View style={styles.cardTitleIcon}>
        <Ionicons name={icon} size={16} color={GREEN} />
      </View>
      <Text style={[styles.cardTitle, { marginBottom: 0, flexShrink: 1 }]}>{text}</Text>
    </View>
  );
}

export default function ProfileScreen({ navigation }) {
  const { t, isRTL, language, setLanguage } = useLanguage();

  const [profile, setProfile] = useState(null);
  const [loyalty, setLoyalty] = useState(null);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      setEmail(user.email || '');

      const [{ data: profileData }, { data: loyaltyData }] = await Promise.all([
        supabase.from('user_profiles').select('*').eq('id', user.id).single(),
        supabase.from('loyalty').select('*').eq('id', user.id).single(),
      ]);

      setProfile(profileData);
      setLoyalty(loyaltyData);
    } catch (error) {
      console.log('PROFILE FETCH ERROR:', error);
    } finally {
      setLoading(false);
    }
  };

  const openEditor = () => {
    setForm({
      name: profile?.name || '',
      age: profile?.age ? String(profile.age) : '',
      height: profile?.height ? String(profile.height) : '',
      weight: profile?.weight ? String(profile.weight) : '',
      target_weight: profile?.target_weight ? String(profile.target_weight) : '',
      sex: profile?.sex || '',
      goals: normalizeGoals(profile?.goals),
      medical_conditions: profile?.medical_conditions || [],
      language: profile?.language || language || 'ar',
    });
    setEditing(true);
  };

  const saveProfile = async () => {
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      /*
       * starting_weight is deliberately excluded.
       * It is written once at sign-up and must never change,
       * otherwise weight-goal progress would reset.
       */
      const updates = {
        name: form.name || null,
        age: form.age ? parseInt(form.age, 10) : null,
        height: form.height ? parseFloat(form.height) : null,
        weight: form.weight ? parseFloat(form.weight) : null,
        target_weight: form.target_weight ? parseFloat(form.target_weight) : null,
        sex: form.sex || null,
        goals: form.goals || [],
        medical_conditions: form.medical_conditions || [],
        language: form.language || 'ar',
      };

      const { error } = await supabase
        .from('user_profiles')
        .update(updates)
        .eq('id', user.id);

      if (error) {
        Alert.alert(t('common.error'), error.message);
        setSaving(false);
        return;
      }

      /* Older accounts may have no starting_weight — backfill once. */
      if (!profile?.starting_weight && updates.weight) {
        await supabase
          .from('user_profiles')
          .update({ starting_weight: updates.weight })
          .eq('id', user.id);
      }

      if (updates.language !== language) {
        await setLanguage(updates.language);
      }

      setEditing(false);
      await fetchProfile();
      Alert.alert(t('common.saved'));
    } catch (error) {
      console.log('PROFILE SAVE ERROR:', error);
      Alert.alert(t('common.error'), t('common.tryAgain'));
    } finally {
      setSaving(false);
    }
  };

  const DELETE_TEXT = {
    button: { ar: 'حذف الحساب', fr: 'Supprimer mon compte', en: 'Delete account' },
    title: { ar: 'حذف الحساب نهائياً؟', fr: 'Supprimer définitivement le compte ?', en: 'Delete your account?' },
    body: {
      ar: 'سيتم حذف حسابك وبياناتك ونقاطك نهائياً. لا يمكن التراجع عن هذا.',
      fr: 'Votre compte, vos données et vos points seront supprimés définitivement. Action irréversible.',
      en: 'Your account, data and points will be deleted for good. This cannot be undone.',
    },
    done: { ar: 'تم حذف حسابك', fr: 'Votre compte a été supprimé', en: 'Your account was deleted' },
  };
  const dt = (key) => DELETE_TEXT[key][language] || DELETE_TEXT[key].en;

  const deleteAccount = () => {
    Alert.alert(dt('title'), dt('body'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: dt('button'),
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.rpc('delete_my_account');
          if (error) {
            console.log('DELETE ACCOUNT ERROR:', error);
            Alert.alert(t('common.error'), t('common.tryAgain'));
            return;
          }
          await supabase.auth.signOut();
          Alert.alert(dt('done'));
          navigation.getParent()?.reset({
            index: 0,
            routes: [{ name: 'Login' }],
          });
        },
      },
    ]);
  };

  const logout = () => {
    Alert.alert(t('auth.logout'), t('auth.logoutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('auth.logout'),
        style: 'destructive',
        onPress: async () => {
          await supabase.auth.signOut();
          navigation.getParent()?.reset({
            index: 0,
            routes: [{ name: 'Login' }],
          });
        },
      },
    ]);
  };

  const toggleCondition = (id) => {
    setForm(prev => {
      const current = prev.medical_conditions || [];
      return {
        ...prev,
        medical_conditions: current.includes(id)
          ? current.filter(c => c !== id)
          : [...current, id],
      };
    });
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={GREEN} />
      </View>
    );
  }

  // ---------- derived ----------
  const heightM = Number(profile?.height) / 100;
  const bmi =
    heightM > 0 && Number(profile?.weight) > 0
      ? (Number(profile.weight) / (heightM * heightM)).toFixed(1)
      : null;

  const bmiLabel =
    bmi === null
      ? '—'
      : bmi < 18.5
        ? t('profile.underweight')
        : bmi < 25
          ? t('profile.normal')
          : bmi < 30
            ? t('profile.overweight')
            : t('profile.obese');

  const startWeight = Number(profile?.starting_weight) || null;
  const currentWeight = Number(profile?.weight) || null;
  const targetWeight = Number(profile?.target_weight) || null;

  const hasGoal =
    startWeight !== null && currentWeight !== null && targetWeight !== null;

  let progressPercent = 0;
  let remainingKg = 0;

  if (hasGoal) {
    const totalDistance = Math.abs(startWeight - targetWeight);
    const covered = Math.abs(startWeight - currentWeight);
    progressPercent = totalDistance > 0 ? (covered / totalDistance) * 100 : 100;
    remainingKg = Math.abs(currentWeight - targetWeight);

    const goingRightWay =
      (targetWeight < startWeight && currentWeight <= startWeight) ||
      (targetWeight > startWeight && currentWeight >= startWeight) ||
      targetWeight === startWeight;

    if (!goingRightWay) progressPercent = 0;
  }

  const initial = (profile?.name || 'U').charAt(0).toUpperCase();
  const mainGoalId = normalizeGoals(profile?.goals)[0];
  const goalLabel = mainGoalId
    ? t(`goals.${mainGoalId}`)
    : '—';

  const rtlText = { textAlign: isRTL ? 'right' : 'left' };
  const kg = t('common.kg');

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* HEADER */}
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <Text style={styles.name}>{profile?.name || t('profile.title')}</Text>
          <Text style={styles.email}>{email}</Text>

          <TouchableOpacity style={styles.editButton} onPress={openEditor}>
            <View style={styles.inlineRow}>
              <Ionicons name="create-outline" size={16} color={GREEN} />
              <Text style={styles.editButtonText}>{t('profile.editProfile')}</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* WEIGHT GOAL */}
        <View style={styles.card}>
          <CardTitle icon="flag-outline" text={t('profile.weightGoal')} isRTL={isRTL} />

          {hasGoal ? (
            <>
              <View style={styles.weightRow}>
                <View style={styles.weightItem}>
                  <Text style={styles.weightLabel}>{t('profile.start')}</Text>
                  <Text style={styles.weightValue}>{startWeight} {kg}</Text>
                </View>
                <Text style={styles.weightArrow}>{isRTL ? '←' : '→'}</Text>
                <View style={styles.weightItem}>
                  <Text style={[styles.weightLabel, { color: GREEN }]}>
                    {t('profile.now')}
                  </Text>
                  <Text style={[styles.weightValue, styles.weightValueCurrent]}>
                    {currentWeight} {kg}
                  </Text>
                </View>
                <Text style={styles.weightArrow}>{isRTL ? '←' : '→'}</Text>
                <View style={styles.weightItem}>
                  <Text style={styles.weightLabel}>{t('profile.target')}</Text>
                  <Text style={styles.weightValue}>{targetWeight} {kg}</Text>
                </View>
              </View>

              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${clampPercent(progressPercent)}%` },
                  ]}
                />
              </View>

              <View style={styles.progressFooter}>
                <Text style={styles.progressText}>
                  {remainingKg <= 0.05
                    ? t('profile.goalAchieved')
                    : t('profile.remaining', {
                        value: `${remainingKg.toFixed(1)} ${kg}`,
                      })}
                </Text>
                <Text style={styles.progressPercent}>
                  {Math.round(clampPercent(progressPercent))}%
                </Text>
              </View>
            </>
          ) : (
            <View style={styles.emptyGoal}>
              <Text style={styles.emptyGoalText}>{t('profile.noGoalYet')}</Text>
              <TouchableOpacity style={styles.smallButton} onPress={openEditor}>
                <Text style={styles.smallButtonText}>{t('profile.setTarget')}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* BODY STATS */}
        <View style={styles.card}>
          <CardTitle icon="stats-chart-outline" text={t('profile.bodyStats')} isRTL={isRTL} />
          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <View style={styles.statIcon}><Ionicons name="scale-outline" size={18} color={GREEN} /></View>
              <Text style={styles.statValue}>
                {profile?.weight ? `${profile.weight} ${kg}` : '—'}
              </Text>
              <Text style={styles.statLabel}>{t('profile.weight')}</Text>
            </View>
            <View style={styles.statBox}>
              <View style={styles.statIcon}><Ionicons name="resize-outline" size={18} color={GREEN} /></View>
              <Text style={styles.statValue}>
                {profile?.height ? `${profile.height} ${t('common.cm')}` : '—'}
              </Text>
              <Text style={styles.statLabel}>{t('profile.height')}</Text>
            </View>
            <View style={styles.statBox}>
              <View style={styles.statIcon}><Ionicons name="calculator-outline" size={18} color={GREEN} /></View>
              <Text style={styles.statValue}>{bmi ?? '—'}</Text>
              <Text style={styles.statLabel}>{bmiLabel}</Text>
            </View>
          </View>
        </View>

        {/* PERSONAL DETAILS */}
        <View style={styles.card}>
          <CardTitle icon="person-outline" text={t('profile.personalDetails')} isRTL={isRTL} />

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{t('profile.age')}</Text>
            <Text style={styles.detailValue}>{profile?.age ?? '—'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{t('profile.sex')}</Text>
            <Text style={styles.detailValue}>
              {profile?.sex === 'Male'
                ? t('onboarding.male')
                : profile?.sex === 'Female'
                  ? t('onboarding.female')
                  : '—'}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{t('profile.goal')}</Text>
            <Text style={styles.detailValue}>{goalLabel}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{t('profile.language')}</Text>
            <Text style={styles.detailValue}>
              {LANGUAGES.find(l => l.id === (profile?.language || 'ar'))?.label}
            </Text>
          </View>
        </View>

        {/* MEDICAL CONDITIONS */}
        <View style={styles.card}>
          <CardTitle icon="medkit-outline" text={t('profile.medicalConditions')} isRTL={isRTL} />
          {(profile?.medical_conditions || []).length === 0 ? (
            <Text style={[styles.mutedText, rtlText]}>
              {t('profile.noneDeclared')}
            </Text>
          ) : (
            <View style={styles.tagRow}>
              {(profile.medical_conditions || []).map(id => (
                <View key={id} style={[styles.tag, styles.inlineRow]}>
                  {CONDITION_ICON[id] ? (
                    <Ionicons name={CONDITION_ICON[id]} size={14} color={GREEN} />
                  ) : null}
                  <Text style={styles.tagText}>{t(`conditions.${id}`)}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* LOYALTY */}
        <View style={styles.card}>
          <CardTitle icon="star-outline" text={t('profile.loyalty')} isRTL={isRTL} />
          <View style={styles.loyaltyRow}>
            <View>
              <Text style={styles.loyaltyPoints}>
                {loyalty?.points ?? 0} {t('common.points')}
              </Text>
              <Text style={styles.mutedText}>{loyalty?.level || 'Bronze'}</Text>
            </View>
            <TouchableOpacity
              style={styles.smallButton}
              onPress={() => navigation.navigate('Rewards')}
            >
              <Text style={styles.smallButtonText}>
                {t('profile.viewRewards')} {isRTL ? '←' : '→'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity style={styles.logoutButton} onPress={logout}>
          <Text style={styles.logoutText}>{t('auth.logout')}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.deleteButton} onPress={deleteAccount}>
          <Text style={styles.deleteText}>{dt('button')}</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* EDIT MODAL */}
      <Modal
        visible={editing}
        animationType="slide"
        transparent
        onRequestClose={() => setEditing(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('profile.editProfile')}</Text>
              <TouchableOpacity onPress={() => setEditing(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.inputLabel, rtlText]}>
                {t('onboarding.nameLabel')}
              </Text>
              <TextInput
                style={[styles.input, rtlText]}
                value={form.name}
                onChangeText={v => setForm(p => ({ ...p, name: v }))}
                placeholder={t('onboarding.namePlaceholder')}
                placeholderTextColor="#ccc"
              />

              <Text style={[styles.inputLabel, rtlText]}>{t('profile.age')}</Text>
              <TextInput
                style={[styles.input, rtlText]}
                value={form.age}
                onChangeText={v => setForm(p => ({ ...p, age: v }))}
                keyboardType="numeric"
                maxLength={3}
                placeholder={t('onboarding.agePlaceholder')}
                placeholderTextColor="#ccc"
              />

              <Text style={[styles.inputLabel, rtlText]}>
                {t('profile.height')} ({t('common.cm')})
              </Text>
              <TextInput
                style={[styles.input, rtlText]}
                value={form.height}
                onChangeText={v => setForm(p => ({ ...p, height: v }))}
                keyboardType="numeric"
                placeholder={t('onboarding.heightPlaceholder')}
                placeholderTextColor="#ccc"
              />

              <Text style={[styles.inputLabel, rtlText]}>
                {t('profile.currentWeight')} ({kg})
              </Text>
              <TextInput
                style={[styles.input, rtlText]}
                value={form.weight}
                onChangeText={v => setForm(p => ({ ...p, weight: v }))}
                keyboardType="numeric"
                placeholder={t('onboarding.weightPlaceholder')}
                placeholderTextColor="#ccc"
              />

              <Text style={[styles.inputLabel, rtlText]}>
                {t('profile.targetWeight')} ({kg})
              </Text>
              <TextInput
                style={[styles.input, rtlText]}
                value={form.target_weight}
                onChangeText={v => setForm(p => ({ ...p, target_weight: v }))}
                keyboardType="numeric"
                placeholder={t('onboarding.targetPlaceholder')}
                placeholderTextColor="#ccc"
              />

              {profile?.starting_weight ? (
                <Text style={[styles.helperText, rtlText]}>
                  {t('profile.startingWeightNote', {
                    value: `${profile.starting_weight} ${kg}`,
                  })}
                </Text>
              ) : null}

              <Text style={[styles.inputLabel, rtlText]}>{t('profile.sex')}</Text>
              <View style={styles.optionRow}>
                {[
                  { id: 'Male', label: t('onboarding.male') },
                  { id: 'Female', label: t('onboarding.female') },
                ].map(s => (
                  <TouchableOpacity
                    key={s.id}
                    style={[styles.optionBtn, form.sex === s.id && styles.optionBtnActive]}
                    onPress={() => setForm(p => ({ ...p, sex: s.id }))}
                  >
                    <Text
                      style={[
                        styles.optionBtnText,
                        form.sex === s.id && styles.optionBtnTextActive,
                      ]}
                    >
                      {s.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.inputLabel, rtlText]}>{t('profile.goal')}</Text>
              {GOAL_IDS.map(id => {
                const active = (form.goals || [])[0] === id;
                return (
                  <TouchableOpacity
                    key={id}
                    style={[styles.listOption, active && styles.listOptionActive]}
                    onPress={() => setForm(p => ({ ...p, goals: [id] }))}
                  >
                    <View style={styles.inlineRow}>
                      <Ionicons name={GOAL_ICON[id]} size={18} color={active ? GREEN : '#8A94A6'} />
                      <Text
                        style={[
                          styles.listOptionText,
                          active && styles.listOptionTextActive,
                        ]}
                      >
                        {t(`goals.${id}`)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}

              <Text style={[styles.inputLabel, rtlText]}>
                {t('profile.medicalConditions')}
              </Text>
              {CONDITION_IDS.map(id => {
                const active = (form.medical_conditions || []).includes(id);
                return (
                  <TouchableOpacity
                    key={id}
                    style={[styles.listOption, active && styles.listOptionActive]}
                    onPress={() => toggleCondition(id)}
                  >
                    <View style={styles.inlineRow}>
                      <Ionicons name={CONDITION_ICON[id]} size={18} color={active ? GREEN : '#8A94A6'} />
                      <Text
                        style={[
                          styles.listOptionText,
                          active && styles.listOptionTextActive,
                        ]}
                      >
                        {t(`conditions.${id}`)}
                      </Text>
                    </View>
                    <Text style={styles.checkmark}>{active ? '✓' : ''}</Text>
                  </TouchableOpacity>
                );
              })}

              <Text style={[styles.inputLabel, rtlText]}>
                {t('profile.language')}
              </Text>
              <View style={styles.optionRow}>
                {LANGUAGES.map(lang => (
                  <TouchableOpacity
                    key={lang.id}
                    style={[
                      styles.optionBtn,
                      form.language === lang.id && styles.optionBtnActive,
                    ]}
                    onPress={() => setForm(p => ({ ...p, language: lang.id }))}
                  >
                    <Text
                      style={[
                        styles.optionBtnText,
                        form.language === lang.id && styles.optionBtnTextActive,
                      ]}
                    >
                      {lang.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={[styles.saveButton, saving && styles.saveButtonDisabled]}
                onPress={saveProfile}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveButtonText}>{t('common.save')}</Text>
                )}
              </TouchableOpacity>

              <View style={{ height: 24 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F7F9' },
  content: { paddingBottom: 24 },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F6F7F9' },

  header: { backgroundColor: '#fff', alignItems: 'center', paddingTop: 60, paddingBottom: 24, paddingHorizontal: 24 },
  avatar: { width: 82, height: 82, borderRadius: 41, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  avatarText: { fontSize: 32, fontWeight: '700', color: '#fff' },
  name: { fontSize: 21, fontWeight: '700', color: '#101828' },
  email: { fontSize: 13, color: '#8A94A6', marginTop: 4 },
  editButton: { marginTop: 16, backgroundColor: GREEN_LIGHT, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20 },
  editButtonText: { fontSize: 13, fontWeight: '700', color: GREEN },

  card: { marginHorizontal: 16, marginTop: 12, backgroundColor: '#fff', borderRadius: 18, padding: 16 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#101828', marginBottom: 14 },

  weightRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  weightItem: { flex: 1, alignItems: 'center' },
  weightLabel: { fontSize: 9, fontWeight: '700', color: '#98A2B3', letterSpacing: 0.5, marginBottom: 4 },
  weightValue: { fontSize: 14, fontWeight: '700', color: '#475467' },
  weightValueCurrent: { fontSize: 17, color: GREEN },
  weightArrow: { fontSize: 14, color: '#D0D5DD', paddingHorizontal: 4 },

  progressTrack: { height: 8, backgroundColor: '#EFF1F4', borderRadius: 5, overflow: 'hidden', marginBottom: 8 },
  progressFill: { height: 8, backgroundColor: GREEN, borderRadius: 5 },
  progressFooter: { flexDirection: 'row', justifyContent: 'space-between' },
  progressText: { fontSize: 12, color: '#8A94A6' },
  progressPercent: { fontSize: 12, fontWeight: '700', color: GREEN },

  emptyGoal: { alignItems: 'center', paddingVertical: 8 },
  emptyGoalText: { fontSize: 13, color: '#8A94A6', textAlign: 'center', lineHeight: 19, marginBottom: 12 },

  statsRow: { flexDirection: 'row', gap: 8 },
  statBox: { flex: 1, backgroundColor: '#F6F7F9', borderRadius: 14, padding: 12, alignItems: 'center' },
  statIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: GREEN_LIGHT, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  cardTitleIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: GREEN_LIGHT, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 14, fontWeight: '700', color: '#101828' },
  statLabel: { fontSize: 10, color: '#8A94A6', marginTop: 2, textAlign: 'center' },

  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#F2F4F7' },
  detailLabel: { fontSize: 13, color: '#8A94A6' },
  detailValue: { fontSize: 13, fontWeight: '600', color: '#101828' },

  mutedText: { fontSize: 13, color: '#8A94A6' },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { backgroundColor: GREEN_LIGHT, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14 },
  tagText: { fontSize: 12, color: GREEN, fontWeight: '600' },

  loyaltyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  loyaltyPoints: { fontSize: 24, fontWeight: '700', color: GREEN },

  smallButton: { backgroundColor: GREEN_LIGHT, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14 },
  smallButtonText: { fontSize: 12, fontWeight: '700', color: GREEN },

  logoutButton: { marginHorizontal: 16, marginTop: 20, backgroundColor: '#fff', borderRadius: 16, paddingVertical: 15, alignItems: 'center' },
  deleteButton: { marginHorizontal: 16, marginTop: 12, paddingVertical: 12, alignItems: 'center' },
  deleteText: { fontSize: 13, color: '#999', textDecorationLine: 'underline' },
  logoutText: { fontSize: 14, fontWeight: '700', color: '#EF4444' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '92%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#101828' },
  modalClose: { fontSize: 18, color: '#8A94A6' },

  inputLabel: { fontSize: 13, fontWeight: '600', color: '#475467', marginBottom: 8, marginTop: 14 },
  input: { borderWidth: 1, borderColor: '#EFF1F4', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 13, fontSize: 15, color: '#101828' },
  helperText: { fontSize: 11, color: '#98A2B3', marginTop: 8, lineHeight: 16 },

  optionRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  optionBtn: { flex: 1, minWidth: 90, paddingVertical: 12, borderRadius: 12, borderWidth: 1.5, borderColor: '#EFF1F4', alignItems: 'center' },
  optionBtnActive: { borderColor: GREEN, backgroundColor: GREEN_LIGHT },
  optionBtnText: { fontSize: 13, color: '#8A94A6', fontWeight: '500' },
  optionBtnTextActive: { color: GREEN, fontWeight: '700' },

  listOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: '#EFF1F4', marginBottom: 8 },
  listOptionActive: { borderColor: GREEN, backgroundColor: GREEN_LIGHT },
  listOptionText: { fontSize: 14, color: '#475467' },
  listOptionTextActive: { color: GREEN, fontWeight: '700' },
  checkmark: { fontSize: 15, fontWeight: '700', color: GREEN },

  saveButton: { backgroundColor: GREEN, paddingVertical: 16, borderRadius: 14, alignItems: 'center', marginTop: 24 },
  saveButtonDisabled: { backgroundColor: '#ccc' },
  saveButtonText: { fontSize: 15, fontWeight: '700', color: '#fff' },
});
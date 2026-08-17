import { useState } from 'react';
import {
  View, Text, TouchableOpacity,
  StyleSheet, ScrollView, ActivityIndicator, Alert
} from 'react-native';
import { useUser } from '../../context/UserContext';
import { useLanguage } from '../../context/LanguageContext';
import { supabase } from '../../lib/supabase';

/*
 * The id values must stay exactly as the backend expects:
 * pregnancy, breastfeeding, hypertension, diabetes.
 * Only the visible label is translated.
 */
const CONDITION_IDS = ['pregnancy', 'breastfeeding', 'hypertension', 'diabetes'];
const CONDITION_EMOJI = {
  pregnancy: '🤰',
  breastfeeding: '🤱',
  hypertension: '❤️',
  diabetes: '🩸',
};

export default function MedicalConditionsScreen({ navigation }) {
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);
  const { userData } = useUser();
  const { t, isRTL, language, refreshLanguage } = useLanguage();

  const toggle = (id) => {
    setSelected(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handleFinish = async () => {
    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();

      const weightValue = parseFloat(userData.weight) || null;

      const { error } = await supabase
        .from('user_profiles')
        .insert({
          id: user.id,
          name: userData.name,
          age: userData.age ? parseInt(userData.age, 10) : null,
          height: parseFloat(userData.height),
          height_unit: userData.heightUnit || 'cm',
          weight: weightValue,
          weight_unit: userData.weightUnit || 'kg',
          starting_weight: weightValue,
          target_weight: userData.targetWeight
            ? parseFloat(userData.targetWeight)
            : null,
          sex: userData.sex,
          goals: userData.goals || [],
          medical_conditions: selected,
          language: userData.language || language || 'ar',
        });

      if (error) {
        Alert.alert(t('common.error'), error.message);
        setLoading(false);
        return;
      }

      await supabase.from('loyalty').insert({ id: user.id, points: 50 });

      // Profile now exists, so the language context can read it.
      await refreshLanguage();

    } catch (error) {
      console.log('Save error:', error);
    }

    setLoading(false);
    navigation.navigate('MainApp');
  };

  const rtlText = { textAlign: isRTL ? 'right' : 'left' };

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
        <Text style={styles.backButtonText}>{isRTL ? '→' : '←'}</Text>
      </TouchableOpacity>

      <View style={styles.progressBar}>
        <View style={[styles.progress, { width: '100%' }]} />
      </View>

      <Text style={styles.title}>{t('onboarding.medicalTitle')}</Text>
      <Text style={styles.subtitle}>{t('onboarding.medicalSubtitle')}</Text>

      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        {CONDITION_IDS.map(id => {
          const active = selected.includes(id);
          return (
            <TouchableOpacity
              key={id}
              style={[styles.option, active && styles.optionActive]}
              onPress={() => toggle(id)}
            >
              <Text style={styles.optionEmoji}>{CONDITION_EMOJI[id]}</Text>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.optionLabel,
                    rtlText,
                    active && styles.optionLabelActive,
                  ]}
                >
                  {t(`conditions.${id}`)}
                </Text>
                <Text style={[styles.optionDesc, rtlText]}>
                  {t(`conditions.${id}Desc`)}
                </Text>
              </View>
              <View style={[styles.checkbox, active && styles.checkboxActive]}>
                {active ? <Text style={styles.checkmark}>✓</Text> : null}
              </View>
            </TouchableOpacity>
          );
        })}
        <View style={{ height: 20 }} />
      </ScrollView>

      <TouchableOpacity
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={handleFinish}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>
            {selected.length > 0
              ? t('common.finish')
              : t('common.skipAndFinish')}
          </Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 28, paddingTop: 60, paddingBottom: 48 },
  backButton: { marginBottom: 8 },
  backButtonText: { fontSize: 24, color: '#1D9E75' },
  progressBar: { height: 4, backgroundColor: '#eee', borderRadius: 2, marginBottom: 40 },
  progress: { height: 4, backgroundColor: '#1D9E75', borderRadius: 2 },
  title: { fontSize: 26, fontWeight: '700', color: '#1a1a1a', marginBottom: 12, textAlign: 'center' },
  subtitle: { fontSize: 14, color: '#888', textAlign: 'center', marginBottom: 24, lineHeight: 20 },
  option: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: '#eee', borderRadius: 14, padding: 16, marginBottom: 12, gap: 14 },
  optionActive: { borderColor: '#1D9E75', backgroundColor: '#E1F5EE' },
  optionEmoji: { fontSize: 28 },
  optionLabel: { fontSize: 15, fontWeight: '600', color: '#1a1a1a', marginBottom: 3 },
  optionLabelActive: { color: '#1D9E75' },
  optionDesc: { fontSize: 12, color: '#888' },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: '#ccc', alignItems: 'center', justifyContent: 'center' },
  checkboxActive: { backgroundColor: '#1D9E75', borderColor: '#1D9E75' },
  checkmark: { color: '#fff', fontSize: 14, fontWeight: '700' },
  button: { backgroundColor: '#1D9E75', paddingVertical: 16, borderRadius: 12, alignItems: 'center' },
  buttonDisabled: { backgroundColor: '#ccc' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
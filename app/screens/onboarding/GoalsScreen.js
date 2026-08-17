import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useUser } from '../../context/UserContext';
import { useLanguage } from '../../context/LanguageContext';

/*
 * The id values must stay exactly as the backend expects:
 * weight_loss, muscle_gain, general_wellness.
 * Only the visible label is translated.
 */
const GOAL_IDS = ['weight_loss', 'muscle_gain', 'general_wellness'];
const GOAL_EMOJI = {
  weight_loss: '🔥',
  muscle_gain: '💪',
  general_wellness: '🌿',
};

export default function GoalsScreen({ navigation }) {
  const [selected, setSelected] = useState('');
  const { updateUser } = useUser();
  const { t, isRTL } = useLanguage();

  const handleNext = () => {
    if (!selected) return;
    updateUser({ goals: [selected] });
    navigation.navigate('MedicalConditions');
  };

  const rtlText = { textAlign: isRTL ? 'right' : 'left' };

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
        <Text style={styles.backButtonText}>{isRTL ? '→' : '←'}</Text>
      </TouchableOpacity>

      <View style={styles.progressBar}>
        <View style={[styles.progress, { width: '85%' }]} />
      </View>

      <Text style={styles.title}>{t('onboarding.goalsTitle')}</Text>
      <Text style={styles.subtitle}>{t('onboarding.goalsSubtitle')}</Text>

      {GOAL_IDS.map(id => (
        <TouchableOpacity
          key={id}
          style={[styles.option, selected === id && styles.optionActive]}
          onPress={() => setSelected(id)}
        >
          <Text style={styles.optionEmoji}>{GOAL_EMOJI[id]}</Text>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.optionLabel,
                rtlText,
                selected === id && styles.optionLabelActive,
              ]}
            >
              {t(`goals.${id}`)}
            </Text>
            <Text style={[styles.optionDesc, rtlText]}>
              {t(`goals.${id}Desc`)}
            </Text>
          </View>
          <View style={[styles.radio, selected === id && styles.radioActive]} />
        </TouchableOpacity>
      ))}

      <TouchableOpacity
        style={[styles.button, !selected && styles.buttonDisabled]}
        onPress={handleNext}
        disabled={!selected}
      >
        <Text style={styles.buttonText}>{t('common.next')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 28, paddingTop: 60, paddingBottom: 48 },
  backButton: { marginBottom: 8 },
  backButtonText: { fontSize: 24, color: '#1D9E75' },
  progressBar: { height: 4, backgroundColor: '#eee', borderRadius: 2, marginBottom: 48 },
  progress: { height: 4, backgroundColor: '#1D9E75', borderRadius: 2 },
  title: { fontSize: 26, fontWeight: '700', color: '#1a1a1a', marginBottom: 12, textAlign: 'center' },
  subtitle: { fontSize: 14, color: '#888', textAlign: 'center', marginBottom: 32 },
  option: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: '#eee', borderRadius: 14, padding: 18, marginBottom: 14, gap: 14 },
  optionActive: { borderColor: '#1D9E75', backgroundColor: '#E1F5EE' },
  optionEmoji: { fontSize: 28 },
  optionLabel: { fontSize: 16, fontWeight: '600', color: '#1a1a1a', marginBottom: 3 },
  optionLabelActive: { color: '#1D9E75' },
  optionDesc: { fontSize: 12, color: '#888' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#ccc' },
  radioActive: { borderColor: '#1D9E75', backgroundColor: '#1D9E75' },
  button: { backgroundColor: '#1D9E75', paddingVertical: 16, borderRadius: 12, alignItems: 'center', marginTop: 'auto' },
  buttonDisabled: { backgroundColor: '#ccc' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform,
  TouchableWithoutFeedback, Keyboard
} from 'react-native';
import { useUser } from '../../context/UserContext';
import { useLanguage } from '../../context/LanguageContext';

export default function TargetWeightScreen({ navigation }) {
  const [targetWeight, setTargetWeight] = useState('');
  const { userData, updateUser } = useUser();
  const { t, isRTL } = useLanguage();

  const currentWeight = parseFloat(userData.weight) || 0;
  const unit = userData.weightUnit || 'kg';

  const handleNext = () => {
    if (!targetWeight) return;
    updateUser({ targetWeight });
    navigation.navigate('Sex');
  };

  const handleSkip = () => {
    updateUser({ targetWeight: '' });
    navigation.navigate('Sex');
  };

  const diff = targetWeight
    ? (parseFloat(targetWeight) - currentWeight).toFixed(1)
    : null;

  const diffMessage = () => {
    if (diff === null || isNaN(diff)) return null;
    const value = `${Math.abs(diff)} ${unit}`;
    if (parseFloat(diff) < 0) return t('onboarding.targetToLose', { value });
    if (parseFloat(diff) > 0) return t('onboarding.targetToGain', { value });
    return t('onboarding.targetMaintain');
  };

  const rtlText = { textAlign: isRTL ? 'right' : 'left' };

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backButtonText}>{isRTL ? '→' : '←'}</Text>
        </TouchableOpacity>

        <View style={styles.progressBar}>
          <View style={[styles.progress, { width: '55%' }]} />
        </View>

        <Text style={styles.title}>{t('onboarding.targetTitle')}</Text>
        <Text style={styles.subtitle}>
          {t('onboarding.targetSubtitle', { current: `${currentWeight} ${unit}` })}
        </Text>

        <View style={styles.inputRow}>
          <TextInput
            style={[styles.input, rtlText]}
            placeholder={t('onboarding.targetPlaceholder')}
            placeholderTextColor="#ccc"
            value={targetWeight}
            onChangeText={setTargetWeight}
            keyboardType="numeric"
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleNext}
          />
          <View style={styles.unitBox}>
            <Text style={styles.unitText}>{unit === 'kg' ? t('common.kg') : unit}</Text>
          </View>
        </View>

        {diffMessage() ? (
          <View style={styles.diffBox}>
            <Text style={styles.diffText}>{diffMessage()}</Text>
          </View>
        ) : null}

        <Text style={styles.hint}>{t('onboarding.targetHint')}</Text>

        <TouchableOpacity
          style={[styles.button, !targetWeight && styles.buttonDisabled]}
          onPress={handleNext}
          disabled={!targetWeight}
        >
          <Text style={styles.buttonText}>{t('common.next')}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
          <Text style={styles.skipButtonText}>{t('common.skip')}</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </TouchableWithoutFeedback>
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
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  input: { flex: 1, borderWidth: 1, borderColor: '#eee', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#1a1a1a' },
  unitBox: { borderRadius: 10, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: '#1D9E75' },
  unitText: { fontSize: 14, color: '#fff', fontWeight: '600' },
  diffBox: { backgroundColor: '#E1F5EE', borderRadius: 12, padding: 14, marginBottom: 16 },
  diffText: { fontSize: 14, color: '#1D9E75', fontWeight: '600', textAlign: 'center' },
  hint: { fontSize: 12, color: '#aaa', textAlign: 'center', marginBottom: 32 },
  button: { backgroundColor: '#1D9E75', paddingVertical: 16, borderRadius: 12, alignItems: 'center', marginTop: 'auto' },
  buttonDisabled: { backgroundColor: '#ccc' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  skipButton: { paddingVertical: 14, alignItems: 'center' },
  skipButtonText: { color: '#888', fontSize: 14, fontWeight: '500' },
});
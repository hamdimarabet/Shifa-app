import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform,
  TouchableWithoutFeedback, Keyboard
} from 'react-native';
import { useUser } from '../../context/UserContext';
import { useLanguage } from '../../context/LanguageContext';
import { LANGUAGES } from '../../lib/i18n';

export default function NameScreen({ navigation }) {
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const { updateUser } = useUser();
  const { t, isRTL, language, setLanguage } = useLanguage();

  const handleNext = () => {
    if (!name || !age) return;
    updateUser({ name, age, language });
    navigation.navigate('Height');
  };

  const rtlText = { textAlign: isRTL ? 'right' : 'left' };

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.topRow}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.backButtonText}>{isRTL ? '→' : '←'}</Text>
          </TouchableOpacity>

          <View style={styles.langRow}>
            {LANGUAGES.map(lang => (
              <TouchableOpacity
                key={lang.id}
                style={[
                  styles.langBtn,
                  language === lang.id && styles.langBtnActive,
                ]}
                onPress={() => setLanguage(lang.id)}
              >
                <Text
                  style={[
                    styles.langText,
                    language === lang.id && styles.langTextActive,
                  ]}
                >
                  {lang.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.progressBar}>
          <View style={[styles.progress, { width: '14%' }]} />
        </View>

        <Text style={styles.title}>{t('onboarding.nameTitle')}</Text>
        <Text style={styles.subtitle}>{t('onboarding.nameSubtitle')}</Text>

        <Text style={[styles.label, rtlText]}>{t('onboarding.nameLabel')}</Text>
        <TextInput
          style={[styles.input, rtlText]}
          placeholder={t('onboarding.namePlaceholder')}
          placeholderTextColor="#ccc"
          value={name}
          onChangeText={setName}
          autoFocus
          returnKeyType="next"
        />

        <Text style={[styles.label, rtlText]}>{t('onboarding.ageLabel')}</Text>
        <TextInput
          style={[styles.input, rtlText]}
          placeholder={t('onboarding.agePlaceholder')}
          placeholderTextColor="#ccc"
          value={age}
          onChangeText={setAge}
          keyboardType="numeric"
          maxLength={3}
          returnKeyType="done"
          onSubmitEditing={handleNext}
        />

        <TouchableOpacity
          style={[styles.button, (!name || !age) && styles.buttonDisabled]}
          onPress={handleNext}
          disabled={!name || !age}
        >
          <Text style={styles.buttonText}>{t('common.next')}</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 28, paddingTop: 60, paddingBottom: 48 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  backButtonText: { fontSize: 24, color: '#1D9E75' },
  langRow: { flexDirection: 'row', gap: 6 },
  langBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, borderWidth: 1, borderColor: '#eee' },
  langBtnActive: { backgroundColor: '#1D9E75', borderColor: '#1D9E75' },
  langText: { fontSize: 11, color: '#888', fontWeight: '500' },
  langTextActive: { color: '#fff', fontWeight: '700' },
  progressBar: { height: 4, backgroundColor: '#eee', borderRadius: 2, marginBottom: 40 },
  progress: { height: 4, backgroundColor: '#1D9E75', borderRadius: 2 },
  title: { fontSize: 26, fontWeight: '700', color: '#1a1a1a', marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 14, color: '#888', textAlign: 'center', marginBottom: 28 },
  label: { fontSize: 14, fontWeight: '600', color: '#444', marginBottom: 8, marginTop: 8 },
  input: { borderWidth: 1, borderColor: '#eee', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#1a1a1a', marginBottom: 16 },
  button: { backgroundColor: '#1D9E75', paddingVertical: 16, borderRadius: 12, alignItems: 'center', marginTop: 'auto' },
  buttonDisabled: { backgroundColor: '#ccc' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
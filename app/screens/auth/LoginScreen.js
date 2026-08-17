import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, Alert,
  KeyboardAvoidingView, Platform,
  TouchableWithoutFeedback, Keyboard
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../context/LanguageContext';
import { LANGUAGES } from '../../lib/i18n';

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { t, isRTL, language, setLanguage } = useLanguage();

  const handleLogin = async () => {
    if (!email || !password) return;
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      Alert.alert(t('auth.loginFailed'), error.message);
    } else {
      navigation.navigate('MainApp');
    }
  };

  const rtlText = { textAlign: isRTL ? 'right' : 'left' };

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.langRow}>
          {LANGUAGES.map(lang => (
            <TouchableOpacity
              key={lang.id}
              style={[styles.langBtn, language === lang.id && styles.langBtnActive]}
              onPress={() => setLanguage(lang.id)}
            >
              <Text
                style={[styles.langText, language === lang.id && styles.langTextActive]}
              >
                {lang.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.logo}>Ø Shifa</Text>
        <Text style={styles.title}>{t('auth.welcomeBack')}</Text>
        <Text style={styles.subtitle}>{t('auth.signInSubtitle')}</Text>

        <TextInput
          style={[styles.input, rtlText]}
          placeholder={t('auth.email')}
          placeholderTextColor="#ccc"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          returnKeyType="next"
        />
        <TextInput
          style={[styles.input, rtlText]}
          placeholder={t('auth.password')}
          placeholderTextColor="#ccc"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          returnKeyType="done"
          onSubmitEditing={handleLogin}
        />

        <TouchableOpacity
          style={[styles.button, (!email || !password) && styles.buttonDisabled]}
          onPress={handleLogin}
          disabled={loading || !email || !password}
        >
          {loading
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.buttonText}>{t('auth.signIn')}</Text>
          }
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.linkBtn}
          onPress={() => navigation.navigate('Signup')}
        >
          <Text style={styles.linkText}>
            {t('auth.noAccount')}{' '}
            <Text style={styles.linkBold}>{t('auth.signup')}</Text>
          </Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 28, paddingTop: 70, paddingBottom: 48 },
  langRow: { flexDirection: 'row', gap: 6, justifyContent: 'center', marginBottom: 24 },
  langBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: '#eee' },
  langBtnActive: { backgroundColor: '#1D9E75', borderColor: '#1D9E75' },
  langText: { fontSize: 12, color: '#888', fontWeight: '500' },
  langTextActive: { color: '#fff', fontWeight: '700' },
  logo: { fontSize: 28, fontWeight: '700', color: '#1D9E75', textAlign: 'center', marginBottom: 32 },
  title: { fontSize: 28, fontWeight: '700', color: '#1a1a1a', textAlign: 'center', marginBottom: 8 },
  subtitle: { fontSize: 15, color: '#888', textAlign: 'center', marginBottom: 36 },
  input: { borderWidth: 1, borderColor: '#eee', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#1a1a1a', marginBottom: 16 },
  button: { backgroundColor: '#1D9E75', paddingVertical: 16, borderRadius: 12, alignItems: 'center', marginTop: 8 },
  buttonDisabled: { backgroundColor: '#ccc' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  linkBtn: { marginTop: 24, alignItems: 'center' },
  linkText: { fontSize: 14, color: '#888' },
  linkBold: { color: '#1D9E75', fontWeight: '600' },
});
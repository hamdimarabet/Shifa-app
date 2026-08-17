import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../context/LanguageContext';

const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '');

/* Detects Arabic characters so each bubble can align itself. */
function containsArabic(text) {
  return /[\u0600-\u06FF]/.test(text || '');
}

export default function ChatScreen({ navigation }) {
  const { t, isRTL, language } = useLanguage();

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState(null);
  const scrollRef = useRef(null);

  /* The greeting follows the user's language, and updates if they switch. */
  useEffect(() => {
    setMessages(current => {
      if (current.length === 0) {
        return [{ role: 'assistant', content: t('chat.greeting') }];
      }
      // Only replace the greeting if it is still the only message.
      if (current.length === 1 && current[0].role === 'assistant') {
        return [{ role: 'assistant', content: t('chat.greeting') }];
      }
      return current;
    });
  }, [language]);

  useEffect(() => {
    fetchProfile();
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages]);

  const fetchProfile = async () => {
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) return;

      const { data, error } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (error) return;
      setProfile(data);
    } catch (error) {
      console.log('FETCH PROFILE ERROR:', error);
    }
  };

  const addPoints = async (pts) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: loyalty } = await supabase
        .from('loyalty')
        .select('points')
        .eq('id', user.id)
        .single();

      await supabase.from('loyalty').upsert({
        id: user.id,
        points: (loyalty?.points || 0) + pts,
      });
    } catch (error) {
      console.log('ADD POINTS ERROR:', error);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMessage = { role: 'user', content: input.trim() };
    const newMessages = [...messages, userMessage];

    setMessages(newMessages);
    setInput('');
    setLoading(true);
    await addPoints(50);

    try {
      const { data: { user } } = await supabase.auth.getUser();

      const safeGoals = Array.isArray(profile?.goals)
        ? profile.goals
        : profile?.goals ? [profile.goals] : [];

      const response = await fetch(`${API_URL}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: userMessage.content,
          user_id: user?.id || 'demo_user',
          age: Number(profile?.age) || 0,
          weight: Number(profile?.weight) || 0,
          height: Number(profile?.height) || 0,
          sex: profile?.sex || '',
          goals: safeGoals,
          preferences: profile?.preferences || '',
          activity_info: profile?.activity_level || '',
          history: '',
          medical_conditions: profile?.medical_conditions || [],
          language: profile?.language || language || 'ar',
          chat_history: newMessages.map(m => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const raw = await response.text();

      if (!response.ok) {
        console.log('CHAT API ERROR:', raw);
        throw new Error(`Chat API failed (${response.status})`);
      }

      const data = JSON.parse(raw);

      setMessages(prev => [...prev, {
        role: 'assistant',
        content: data.response || data.answer || data.message || '—',
      }]);
    } catch (error) {
      console.log('CHAT ERROR:', error);
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: t('chat.errorReply'),
      }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backBtn}>
            {isRTL ? '→' : '←'} {t('common.back')}
          </Text>
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerName}>{t('chat.title')}</Text>
          <Text style={styles.headerSub}>{t('chat.subtitle')}</Text>
        </View>

        <View style={styles.onlineIndicator} />
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.messages}
        contentContainerStyle={{ padding: 16 }}
        showsVerticalScrollIndicator={false}
      >
        {messages.map((msg, i) => {
          const arabic = containsArabic(msg.content);
          return (
            <View
              key={i}
              style={[
                styles.bubble,
                msg.role === 'user' ? styles.userBubble : styles.aiBubble,
              ]}
            >
              {msg.role === 'assistant' ? (
                <Text style={styles.riaLabel}>{t('chat.title')}</Text>
              ) : null}
              <Text
                style={[
                  styles.bubbleText,
                  msg.role === 'user' ? styles.userText : styles.aiText,
                  arabic && styles.arabicText,
                ]}
              >
                {msg.content}
              </Text>
            </View>
          );
        })}

        {loading ? (
          <View style={styles.aiBubble}>
            <Text style={styles.riaLabel}>{t('chat.title')}</Text>
            <ActivityIndicator size="small" color="#1D9E75" />
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.inputRow}>
        <TextInput
          style={[
            styles.input,
            containsArabic(input) && { textAlign: 'right' },
          ]}
          placeholder={t('chat.placeholder')}
          placeholderTextColor="#ccc"
          value={input}
          onChangeText={setInput}
          multiline
          maxLength={500}
        />
        <TouchableOpacity
          style={[
            styles.sendBtn,
            (!input.trim() || loading) && styles.sendBtnDisabled,
          ]}
          onPress={sendMessage}
          disabled={!input.trim() || loading}
        >
          <Text style={styles.sendBtnText}>{t('chat.send')}</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f8f8' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, paddingTop: 60, backgroundColor: '#fff', borderBottomWidth: 0.5, borderBottomColor: '#eee' },
  backBtn: { fontSize: 15, color: '#1D9E75', fontWeight: '500' },
  headerCenter: { alignItems: 'center' },
  headerName: { fontSize: 16, fontWeight: '700', color: '#1a1a1a' },
  headerSub: { fontSize: 12, color: '#888' },
  onlineIndicator: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#1D9E75' },
  messages: { flex: 1 },
  bubble: { maxWidth: '85%', borderRadius: 16, padding: 12, marginBottom: 12 },
  userBubble: { backgroundColor: '#1D9E75', alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  aiBubble: { backgroundColor: '#fff', alignSelf: 'flex-start', borderBottomLeftRadius: 4, elevation: 2 },
  riaLabel: { fontSize: 11, color: '#1D9E75', fontWeight: '600', marginBottom: 4 },
  bubbleText: { fontSize: 15, lineHeight: 23 },
  arabicText: { textAlign: 'right', writingDirection: 'rtl' },
  userText: { color: '#fff' },
  aiText: { color: '#1a1a1a' },
  inputRow: { flexDirection: 'row', padding: 12, backgroundColor: '#fff', borderTopWidth: 0.5, borderTopColor: '#eee', gap: 8, alignItems: 'flex-end' },
  input: { flex: 1, borderWidth: 1, borderColor: '#eee', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, color: '#1a1a1a', maxHeight: 100 },
  sendBtn: { backgroundColor: '#1D9E75', borderRadius: 20, paddingHorizontal: 18, paddingVertical: 10 },
  sendBtnDisabled: { backgroundColor: '#ccc' },
  sendBtnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
});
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
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { earnBadge } from '../../lib/badges';
import { useLanguage } from '../../context/LanguageContext';

const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '');

/* Detects Arabic characters so each bubble can align itself. */
function containsArabic(text) {
  return /[\u0600-\u06FF]/.test(text || '');
}

/*
 * Turns the chatbot's order_request into a cart for the order form,
 * using the products table so prices match the store.
 */
async function buildCartFromOrder(orderRequest) {
  const wanted = (orderRequest?.items || []).filter(item => item?.product);
  if (wanted.length === 0) return null;

  const { data: products, error } = await supabase
    .from('products')
    .select('*')
    .in('name', wanted.map(item => item.product));

  if (error || !products?.length) return null;

  const cart = wanted
    .map(item => {
      const product = products.find(p => p.name === item.product);
      if (!product) return null;
      return {
        ...product,
        qty: Math.max(1, Math.round(Number(item.quantity) || 1)),
      };
    })
    .filter(Boolean);

  if (cart.length === 0) return null;

  const total = cart.reduce(
    (sum, item) => sum + Number(item.price) * item.qty,
    0
  );

  return { cart, total, currency: cart[0].currency || 'TND' };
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

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMessage = { role: 'user', content: input.trim() };
    const newMessages = [...messages, userMessage];

    setMessages(newMessages);
    setInput('');
    setLoading(true);
    earnBadge('first_chat', language);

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

      let order = null;
      if (data.order_request) {
        try {
          order = await buildCartFromOrder(data.order_request);
        } catch (orderError) {
          console.log('CHAT ORDER ERROR:', orderError);
        }
      }

      setMessages(prev => [...prev, {
        role: 'assistant',
        content: data.response || data.answer || data.message || '—',
        order,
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

      <Text style={styles.disclaimer}>
        {{
          ar: 'شفاء يقدم معلومات عامة عن الصحة والعافية، وليست نصيحة طبية. استشر طبيبك.',
          fr: 'Shifa donne des informations générales de bien-être, pas un avis médical. Consultez votre médecin.',
          en: 'Shifa gives general wellness information, not medical advice. Ask your doctor.',
        }[language] || 'Shifa gives general wellness information, not medical advice. Ask your doctor.'}
      </Text>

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

              {msg.order ? (
                <View style={styles.orderCard}>
                  {msg.order.cart.map(item => (
                    <View key={item.id} style={styles.orderLine}>
                      <Text style={styles.orderLineName} numberOfLines={1}>
                        {item.name} × {item.qty}
                      </Text>
                      <Text style={styles.orderLinePrice}>
                        {Number(item.price) * item.qty} {item.currency || 'TND'}
                      </Text>
                    </View>
                  ))}

                  <View style={styles.orderTotalRow}>
                    <Text style={styles.orderTotalLabel}>{t('store.total')}</Text>
                    <Text style={styles.orderTotalValue}>
                      {msg.order.total} {msg.order.currency}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={styles.orderButton}
                    onPress={() =>
                      navigation.navigate('OrderForm', {
                        cart: msg.order.cart,
                        total: msg.order.total,
                      })
                    }
                  >
                    <Ionicons name="cart-outline" size={18} color="#fff" />
                    <Text style={styles.orderButtonText}>
                      {t('chat.completeOrder')}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}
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
  disclaimer: { fontSize: 11, color: '#888', textAlign: 'center', paddingHorizontal: 16, paddingVertical: 6, backgroundColor: '#fafafa' },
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
  orderCard: { marginTop: 10, backgroundColor: '#E1F5EE', borderRadius: 12, padding: 12, gap: 6 },
  orderLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  orderLineName: { flex: 1, fontSize: 14, color: '#1a1a1a', fontWeight: '600' },
  orderLinePrice: { fontSize: 14, color: '#1D9E75', fontWeight: '700' },
  orderTotalRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#BFE8D8', paddingTop: 6, marginTop: 2 },
  orderTotalLabel: { fontSize: 14, color: '#1a1a1a', fontWeight: '700' },
  orderTotalValue: { fontSize: 15, color: '#1D9E75', fontWeight: '800' },
  orderButton: { marginTop: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#1D9E75', borderRadius: 12, paddingVertical: 12 },
  orderButtonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
import { useState } from 'react';
import {
  View, Text, ScrollView, TextInput, Image,
  TouchableOpacity, StyleSheet, Alert, ActivityIndicator,
  KeyboardAvoidingView, Platform
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { addLoyaltyPoints, ORDER_POINTS_PER_ITEM } from '../../lib/loyalty';
import { syncBadges, BADGES, badgeText } from '../../lib/badges';
import { useLanguage } from '../../context/LanguageContext';

export default function OrderFormScreen({ route, navigation }) {
  const { cart, total } = route.params;
  const { t, isRTL, language } = useLanguage();

  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    address: '',
    city: '',
    notes: '',
  });

  const update = (key, value) => setForm(prev => ({ ...prev, [key]: value }));

  const currencyOf = (item) => item?.currency || 'TND';
  const totalLabel = `${total.toFixed(2)} TND`;
  const pointsToAdd = cart.reduce((sum, i) => sum + i.qty * ORDER_POINTS_PER_ITEM, 0);

  const handleOrder = async () => {
    if (!form.name || !form.phone || !form.address || !form.city) {
      Alert.alert(t('common.error'), t('order.fillRequired'));
      return;
    }

    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();

    const { error } = await supabase
      .from('orders')
      .insert({
        user_id: user.id,
        customer_name: form.name,
        phone: form.phone,
        address: form.address,
        city: form.city,
        notes: form.notes,
        items: cart,
        total: total,
        status: 'pending',
        payment_method: 'COD',
      });

    if (error) {
      Alert.alert(t('common.error'), t('common.tryAgain'));
      setLoading(false);
      return;
    }

    await addLoyaltyPoints(user.id, pointsToAdd);

    // First order / loyal customer badges, shown in the confirmation.
    const { newBadges } = await syncBadges();
    const badgeLines = newBadges
      .filter((id) => id !== 'welcome')
      .map((id) => BADGES.find((b) => b.id === id))
      .filter(Boolean)
      .map((badge) => '- ' + badgeText(badge, language)[0]);

    setLoading(false);

    Alert.alert(
      `🎉 ${t('order.orderPlaced')}`,
      `${t('order.orderThanks', {
        name: form.name,
        total: totalLabel,
        city: form.city,
      })}\n\n${t('order.cod')}\n\n${t('order.orderPointsLine', {
        points: pointsToAdd,
      })}${badgeLines.length ? '\n\n' + badgeLines.join('\n') : ''}`,
      [{ text: t('order.great'), onPress: () => navigation.navigate('MainApp') }]
    );
  };

  const rtlText = { textAlign: isRTL ? 'right' : 'left' };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backBtn}>
            {isRTL ? '→' : '←'} {t('common.back')}
          </Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('order.title')}</Text>
        <View style={{ width: 50 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ padding: 16, gap: 12 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Order summary */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, rtlText]}>
            {t('order.orderSummary')}
          </Text>

          {cart.map((item, i) => (
            <View key={i} style={styles.orderItem}>
              {item.image_url ? (
                <Image source={{ uri: item.image_url }} style={styles.orderItemImage} />
              ) : (
                <Text style={styles.orderItemEmoji}>{item.image_emoji || '🌿'}</Text>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.orderItemName} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.orderItemQty}>
                  {t('order.qty')}: {item.qty}
                </Text>
              </View>
              <Text style={styles.orderItemPrice}>
                {(item.price * item.qty).toFixed(2)} {currencyOf(item)}
              </Text>
            </View>
          ))}

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>{t('store.total')}</Text>
            <Text style={styles.totalValue}>{totalLabel}</Text>
          </View>
        </View>

        {/* Payment method */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, rtlText]}>
            {t('order.paymentMethod')}
          </Text>
          <View style={styles.codBadge}>
            <Text style={styles.codEmoji}>💵</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.codTitle}>{t('order.cod')}</Text>
              <Text style={styles.codDesc}>{t('order.codDesc')}</Text>
            </View>
            <Text style={styles.codCheck}>✓</Text>
          </View>
        </View>

        {/* Delivery info */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, rtlText]}>
            {t('order.deliveryInfo')}
          </Text>

          <Text style={[styles.inputLabel, rtlText]}>{t('order.fullName')} *</Text>
          <TextInput
            style={[styles.input, rtlText]}
            placeholder={t('order.namePlaceholder')}
            placeholderTextColor="#ccc"
            value={form.name}
            onChangeText={v => update('name', v)}
          />

          <Text style={[styles.inputLabel, rtlText]}>{t('order.phone')} *</Text>
          <TextInput
            style={[styles.input, rtlText]}
            placeholder="+216 XX XXX XXX"
            placeholderTextColor="#ccc"
            value={form.phone}
            onChangeText={v => update('phone', v)}
            keyboardType="phone-pad"
          />

          <Text style={[styles.inputLabel, rtlText]}>{t('order.city')} *</Text>
          <TextInput
            style={[styles.input, rtlText]}
            placeholder={t('order.cityPlaceholder')}
            placeholderTextColor="#ccc"
            value={form.city}
            onChangeText={v => update('city', v)}
          />

          <Text style={[styles.inputLabel, rtlText]}>{t('order.address')} *</Text>
          <TextInput
            style={[styles.input, styles.inputMultiline, rtlText]}
            placeholder={t('order.addressPlaceholder')}
            placeholderTextColor="#ccc"
            value={form.address}
            onChangeText={v => update('address', v)}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />

          <Text style={[styles.inputLabel, rtlText]}>{t('order.notes')}</Text>
          <TextInput
            style={[styles.input, styles.inputMultiline, rtlText]}
            placeholder={t('order.notesPlaceholder')}
            placeholderTextColor="#ccc"
            value={form.notes}
            onChangeText={v => update('notes', v)}
            multiline
            numberOfLines={2}
            textAlignVertical="top"
          />
        </View>

        {/* Points info */}
        <View style={styles.pointsCard}>
          <Text style={styles.pointsCardText}>
            ⭐ {t('store.willEarn', { value: pointsToAdd })}
          </Text>
        </View>

        {/* Place order */}
        <TouchableOpacity
          style={[styles.orderBtn, loading && styles.orderBtnDisabled]}
          onPress={handleOrder}
          disabled={loading}
        >
          {loading
            ? <ActivityIndicator color="#fff" />
            : (
              <Text style={styles.orderBtnText}>
                {t('order.placeOrderAmount', { total: totalLabel })}
              </Text>
            )
          }
        </TouchableOpacity>

        <View style={{ height: 20 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f8f8' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, paddingTop: 60, backgroundColor: '#fff', borderBottomWidth: 0.5, borderBottomColor: '#eee' },
  backBtn: { fontSize: 15, color: '#1D9E75', fontWeight: '500' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#1a1a1a' },
  scroll: { flex: 1 },
  section: { backgroundColor: '#fff', borderRadius: 16, padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#1a1a1a', marginBottom: 14 },
  orderItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: '#f0f0f0' },
  orderItemEmoji: { fontSize: 24, width: 40, textAlign: 'center' },
  orderItemImage: { width: 40, height: 40, borderRadius: 8 },
  orderItemName: { fontSize: 14, fontWeight: '600', color: '#1a1a1a' },
  orderItemQty: { fontSize: 12, color: '#888', marginTop: 2 },
  orderItemPrice: { fontSize: 14, fontWeight: '700', color: '#1D9E75' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12, marginTop: 4 },
  totalLabel: { fontSize: 16, fontWeight: '700', color: '#1a1a1a' },
  totalValue: { fontSize: 20, fontWeight: '700', color: '#1D9E75' },
  codBadge: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#E1F5EE', borderRadius: 12, padding: 14 },
  codEmoji: { fontSize: 28 },
  codTitle: { fontSize: 14, fontWeight: '600', color: '#1a1a1a' },
  codDesc: { fontSize: 12, color: '#888', marginTop: 2 },
  codCheck: { fontSize: 18, color: '#1D9E75', fontWeight: '700' },
  inputLabel: { fontSize: 13, fontWeight: '600', color: '#888', marginBottom: 6, marginTop: 12 },
  input: { borderWidth: 1, borderColor: '#eee', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 15, color: '#1a1a1a' },
  inputMultiline: { height: 80, paddingTop: 12 },
  pointsCard: { backgroundColor: '#FFF9E6', borderRadius: 12, padding: 14, alignItems: 'center' },
  pointsCardText: { fontSize: 14, color: '#F59E0B', fontWeight: '600', textAlign: 'center' },
  orderBtn: { backgroundColor: '#1D9E75', paddingVertical: 18, borderRadius: 14, alignItems: 'center' },
  orderBtnDisabled: { backgroundColor: '#ccc' },
  orderBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
import { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TextInput, Image,
  TouchableOpacity, StyleSheet, Alert, ActivityIndicator,
  KeyboardAvoidingView, Platform
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { ORDER_POINTS_PER_ITEM, REDEEM_REWARDS, rewardDiscount } from '../../lib/loyalty';
import { syncBadges, BADGES, badgeText } from '../../lib/badges';
import { useLanguage } from '../../context/LanguageContext';

const REWARD_TITLES = {
  rewardDelivery: { ar: 'توصيل مجاني', fr: 'Livraison offerte', en: 'Free delivery' },
  rewardDiscount: { ar: 'خصم 10%', fr: '10% de remise', en: '10% discount' },
  rewardFree: { ar: 'منتج مجاني (الأرخص في السلة)', fr: 'Produit offert (le moins cher)', en: 'Free product (cheapest item)' },
  rewardVip: { ar: 'باقة VIP (حتى 200 د.ت)', fr: 'Pack VIP (jusqu\'à 200 TND)', en: 'VIP pack (up to 200 TND)' },
};

const REDEEM_TEXT = {
  title: { ar: 'استعمل مكافأة', fr: 'Utiliser une récompense', en: 'Use a reward' },
  balance: { ar: 'نقاطك', fr: 'Vos points', en: 'Your points' },
  none: { ar: 'لا توجد مكافأة متاحة بعد', fr: 'Aucune récompense disponible', en: 'No reward available yet' },
  discount: { ar: 'الخصم', fr: 'Remise', en: 'Discount' },
  spent: { ar: 'نقطة مستعملة', fr: 'points utilisés', en: 'points used' },
  notEnough: { ar: 'نقاطك لا تكفي لهذه المكافأة', fr: 'Pas assez de points pour cette récompense', en: 'Not enough points for this reward' },
  pts: { ar: 'نقطة', fr: 'pts', en: 'pts' },
  noEarnWithReward: {
    ar: 'الطلب بمكافأة لا يمنح نقاطاً جديدة',
    fr: 'Une commande avec récompense ne rapporte pas de points',
    en: 'Orders using a reward earn no new points',
  },
  afterDelivery: {
    ar: 'ستُضاف {points} نقطة إلى رصيدك عند استلام الطلب',
    fr: '{points} points seront ajoutés à la livraison',
    en: '{points} points will be added once your order is delivered',
  },
};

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
  const pointsPerOrder = cart.reduce((sum, i) => sum + i.qty * ORDER_POINTS_PER_ITEM, 0);

  const tx = (key) => REDEEM_TEXT[key][language] || REDEEM_TEXT[key].en;
  const rewardTitle = (key) => REWARD_TITLES[key][language] || REWARD_TITLES[key].en;

  const [points, setPoints] = useState(0);
  const [rewardKey, setRewardKey] = useState(null);
  const reward = REDEEM_REWARDS.find((r) => r.key === rewardKey) || null;
  const discount = reward ? rewardDiscount(reward.key, cart, total) : 0;
  const finalTotal = Math.max(0, total - discount);
  // An order paid with reward points earns no new points.
  const pointsToAdd = reward ? 0 : pointsPerOrder;
  const totalLabel = `${finalTotal.toFixed(2)} TND`;

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from('loyalty').select('points').eq('id', user.id).maybeSingle();
      setPoints(data?.points || 0);
    })();
  }, []);

  const toggleReward = (key) => setRewardKey((cur) => (cur === key ? null : key));

  const handleOrder = async () => {
    if (!form.name || !form.phone || !form.address || !form.city) {
      Alert.alert(t('common.error'), t('order.fillRequired'));
      return;
    }

    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();

    // Check the balance again right before spending it.
    if (reward) {
      const { data: row } = await supabase.from('loyalty').select('points').eq('id', user.id).maybeSingle();
      if ((row?.points || 0) < reward.points) {
        setPoints(row?.points || 0);
        setRewardKey(null);
        Alert.alert(t('common.error'), tx('notEnough'));
        setLoading(false);
        return;
      }
    }

    const rewardNote = reward
      ? `[Reward: ${REWARD_TITLES[reward.key].en}, -${reward.points} pts, -${discount.toFixed(2)} TND]`
      : '';
    const notes = [form.notes, rewardNote].filter(Boolean).join('\n');

    const { error } = await supabase
      .from('orders')
      .insert({
        user_id: user.id,
        customer_name: form.name,
        phone: form.phone,
        address: form.address,
        city: form.city,
        notes,
        items: cart,
        total: finalTotal,
        points_spent: reward ? reward.points : 0,
        status: 'pending',
        payment_method: 'COD',
      });

    if (error) {
      if (String(error.message || '').includes('NOT_ENOUGH_POINTS')) {
        setRewardKey(null);
        Alert.alert(t('common.error'), tx('notEnough'));
      } else {
        Alert.alert(t('common.error'), t('common.tryAgain'));
      }
      setLoading(false);
      return;
    }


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
      })}\n\n${t('order.cod')}\n\n${pointsToAdd > 0 ? tx('afterDelivery').replace('{points}', pointsToAdd) : ''}${reward ? '\n' + rewardTitle(reward.key) + ': -' + reward.points + ' ' + tx('pts') : ''}${badgeLines.length ? '\n\n' + badgeLines.join('\n') : ''}`,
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

          {reward && discount > 0 && (
            <View style={styles.discountRow}>
              <Text style={styles.discountLabel}>{tx('discount')} ({rewardTitle(reward.key)})</Text>
              <Text style={styles.discountValue}>-{discount.toFixed(2)} TND</Text>
            </View>
          )}

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>{t('store.total')}</Text>
            <Text style={styles.totalValue}>{totalLabel}</Text>
          </View>
        </View>

        {/* Rewards */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, rtlText]}>{tx('title')}</Text>
          <Text style={[styles.rewardBalance, rtlText]}>⭐ {tx('balance')}: {points}</Text>
          {REDEEM_REWARDS.filter((r) => points >= r.points).length === 0 && (
            <Text style={[styles.rewardNone, rtlText]}>{tx('none')}</Text>
          )}
          {REDEEM_REWARDS.filter((r) => points >= r.points).map((r) => {
            const selected = rewardKey === r.key;
            return (
              <TouchableOpacity
                key={r.key}
                style={[styles.rewardOption, selected && styles.rewardOptionOn]}
                onPress={() => toggleReward(r.key)}
              >
                <Text style={styles.rewardCheck}>{selected ? '✓' : '○'}</Text>
                <Text style={[styles.rewardName, rtlText]}>{rewardTitle(r.key)}</Text>
                <Text style={styles.rewardCost}>{r.points} {tx('pts')}</Text>
              </TouchableOpacity>
            );
          })}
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
            {pointsToAdd > 0
              ? `⭐ ${t('store.willEarn', { value: pointsToAdd })}`
              : `ℹ️ ${tx('noEarnWithReward')}`}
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
  discountRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10 },
  discountLabel: { fontSize: 14, color: '#555', flex: 1 },
  discountValue: { fontSize: 14, fontWeight: '700', color: '#E24B4A' },
  rewardBalance: { fontSize: 14, color: '#F59E0B', fontWeight: '600', marginBottom: 10 },
  rewardNone: { fontSize: 13, color: '#999' },
  rewardOption: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#eee', marginTop: 8 },
  rewardOptionOn: { borderColor: '#1D9E75', backgroundColor: '#E8F7F1' },
  rewardCheck: { fontSize: 16, color: '#1D9E75', width: 18, textAlign: 'center' },
  rewardName: { flex: 1, fontSize: 14, fontWeight: '600', color: '#1a1a1a' },
  rewardCost: { fontSize: 13, fontWeight: '700', color: '#F59E0B' },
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
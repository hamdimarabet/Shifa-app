import { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Image,
  StyleSheet, ActivityIndicator, Modal
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../context/LanguageContext';

/*
 * Category ids are the values stored in the products table.
 * Only the visible label is translated.
 */
const CATEGORY_IDS = [
  'All',
  'Weight Management',
  'Detox',
  'Digestive Health',
  'Circulation',
  'Fitness',
  'Immunity',
  'Wellness',
  'Beauty',
  'Energy',
];

/*
 * Shows a real product photo when image_url exists and loads.
 * Falls back to the emoji if the URL is missing, broken or expired.
 */
function ProductImage({ product, size, radius, emojiSize }) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(product?.image_url) && !failed;

  return (
    <View
      style={[
        styles.imageBox,
        { width: size, height: size, borderRadius: radius },
      ]}
    >
      {showImage ? (
        <Image
          source={{ uri: product.image_url }}
          style={{ width: size, height: size, borderRadius: radius }}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Text style={{ fontSize: emojiSize }}>
          {product?.image_emoji || '🌿'}
        </Text>
      )}
    </View>
  );
}

export default function StoreScreen({ navigation }) {
  const { t, isRTL } = useLanguage();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [cart, setCart] = useState([]);
  const [cartVisible, setCartVisible] = useState(false);
  const [category, setCategory] = useState('All');

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: true });
    if (!error) setProducts(data || []);
    setLoading(false);
  };

  const addToCart = (product) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === product.id);
      if (existing) {
        return prev.map(i =>
          i.id === product.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [...prev, { ...product, qty: 1 }];
    });
    setSelectedProduct(null);
  };

  const removeFromCart = (id) => {
    setCart(prev => prev.filter(i => i.id !== id));
  };

  const cartTotal = cart.reduce((sum, i) => sum + Number(i.price) * i.qty, 0);
  const cartCount = cart.reduce((sum, i) => sum + i.qty, 0);

  const currencyOf = (item) => item?.currency || 'TND';

  const categoryLabel = (id) =>
    id === 'All' ? t('store.all') : id;

  const handleCheckout = () => {
    if (cart.length === 0) return;
    setCartVisible(false);
    navigation.navigate('OrderForm', { cart, total: cartTotal });
  };

  const filtered = category === 'All'
    ? products
    : products.filter(p => p.category === category);

  const rtlText = { textAlign: isRTL ? 'right' : 'left' };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1D9E75" />
      </View>
    );
  }

  return (
    <View style={styles.container}>

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{t('store.title')}</Text>
        <TouchableOpacity
          style={styles.cartBtn}
          onPress={() => setCartVisible(true)}
        >
          <Text style={styles.cartBtnText}>
            🛒 {cartCount > 0 ? cartCount : ''}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Categories */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.categories}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      >
        {CATEGORY_IDS.map(cat => (
          <TouchableOpacity
            key={cat}
            style={[styles.catBtn, category === cat && styles.catBtnActive]}
            onPress={() => setCategory(cat)}
          >
            <Text style={[styles.catText, category === cat && styles.catTextActive]}>
              {categoryLabel(cat)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Products grid */}
      <ScrollView
        style={styles.products}
        contentContainerStyle={styles.productsGrid}
        showsVerticalScrollIndicator={false}
      >
        {filtered.length === 0 ? (
          <Text style={styles.emptyProducts}>{t('store.noProducts')}</Text>
        ) : filtered.map(product => (
          <TouchableOpacity
            key={product.id}
            style={styles.productCard}
            onPress={() => setSelectedProduct(product)}
          >
            <ProductImage product={product} size={92} radius={14} emojiSize={36} />

            <Text style={styles.productName} numberOfLines={2}>
              {product.name}
            </Text>

            <Text style={styles.productCategory} numberOfLines={1}>
              {product.category}
            </Text>

            <View style={styles.priceRow}>
              <Text style={styles.productPrice}>
                {product.price} {currencyOf(product)}
              </Text>
              {product.old_price ? (
                <Text style={styles.oldPrice}>{product.old_price}</Text>
              ) : null}
            </View>

            <TouchableOpacity
              style={styles.addBtn}
              onPress={() => addToCart(product)}
            >
              <Text style={styles.addBtnText}>{t('store.addToCart')}</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        ))}
        <View style={{ height: 20 }} />
      </ScrollView>

      {/* Product detail modal */}
      <Modal
        visible={!!selectedProduct}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedProduct(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <TouchableOpacity
              style={styles.modalClose}
              onPress={() => setSelectedProduct(null)}
            >
              <Text style={styles.modalCloseText}>✕</Text>
            </TouchableOpacity>

            {selectedProduct && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.modalImageWrap}>
                  <ProductImage
                    product={selectedProduct}
                    size={170}
                    radius={20}
                    emojiSize={64}
                  />
                </View>

                <Text style={[styles.modalName, rtlText]}>
                  {selectedProduct.name}
                </Text>
                <Text style={[styles.modalCategory, rtlText]}>
                  {selectedProduct.category}
                  {selectedProduct.pack_size ? ` • ${selectedProduct.pack_size}` : ''}
                </Text>

                <Text style={[styles.modalDesc, rtlText]}>
                  {selectedProduct.description}
                </Text>

                {(selectedProduct.benefits || []).length > 0 ? (
                  <View style={styles.infoBox}>
                    <Text style={[styles.infoTitle, rtlText]}>
                      ✅ {t('store.benefits')}
                    </Text>
                    {selectedProduct.benefits.map((b, i) => (
                      <Text key={i} style={[styles.infoText, rtlText]}>• {b}</Text>
                    ))}
                  </View>
                ) : null}

                {selectedProduct.usage ? (
                  <View style={styles.infoBox}>
                    <Text style={[styles.infoTitle, rtlText]}>
                      💊 {t('store.howToUse')}
                    </Text>
                    <Text style={[styles.infoText, rtlText]}>
                      {selectedProduct.usage}
                    </Text>
                  </View>
                ) : null}

                {(selectedProduct.precautions || []).length > 0 ? (
                  <View style={styles.warningBox}>
                    <Text style={[styles.warningTitle, rtlText]}>
                      ⚠️ {t('store.precautions')}
                    </Text>
                    {selectedProduct.precautions.map((p, i) => (
                      <Text key={i} style={[styles.warningText, rtlText]}>• {p}</Text>
                    ))}
                  </View>
                ) : null}

                <View style={styles.modalTags}>
                  {(selectedProduct.tags || []).map((tag, i) => (
                    <View key={i} style={styles.tag}>
                      <Text style={styles.tagText}>#{tag}</Text>
                    </View>
                  ))}
                </View>

                <View style={styles.modalFooter}>
                  <View>
                    <Text style={styles.modalPrice}>
                      {selectedProduct.price} {currencyOf(selectedProduct)}
                    </Text>
                    {selectedProduct.old_price ? (
                      <Text style={styles.modalOldPrice}>
                        {selectedProduct.old_price} {currencyOf(selectedProduct)}
                      </Text>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    style={styles.modalAddBtn}
                    onPress={() => addToCart(selectedProduct)}
                  >
                    <Text style={styles.modalAddBtnText}>
                      {t('store.addToCart')}
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.pointsNote}>{t('store.pointsEarned')}</Text>

                <View style={{ height: 20 }} />
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Cart modal */}
      <Modal
        visible={cartVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setCartVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <TouchableOpacity
              style={styles.modalClose}
              onPress={() => setCartVisible(false)}
            >
              <Text style={styles.modalCloseText}>✕</Text>
            </TouchableOpacity>

            <Text style={[styles.modalName, rtlText]}>{t('store.yourCart')}</Text>

            {cart.length === 0 ? (
              <Text style={styles.emptyCart}>{t('store.emptyCart')}</Text>
            ) : (
              <>
                <ScrollView style={{ maxHeight: 320 }}>
                  {cart.map(item => (
                    <View key={item.id} style={styles.cartItem}>
                      <ProductImage
                        product={item}
                        size={46}
                        radius={10}
                        emojiSize={22}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cartItemName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.cartItemPrice}>
                          {item.price} {currencyOf(item)} × {item.qty}
                        </Text>
                      </View>
                      <TouchableOpacity onPress={() => removeFromCart(item.id)}>
                        <Text style={{ color: '#ff4444', fontSize: 18 }}>✕</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>

                <View style={styles.cartTotal}>
                  <Text style={styles.cartTotalLabel}>{t('store.total')}</Text>
                  <Text style={styles.cartTotalValue}>
                    {cartTotal.toFixed(2)} TND
                  </Text>
                </View>

                <Text style={styles.pointsNote}>
                  {t('store.willEarn', {
                    value: cart.reduce((s, i) => s + i.qty * 100, 0),
                  })}
                </Text>

                <TouchableOpacity
                  style={styles.checkoutBtn}
                  onPress={handleCheckout}
                >
                  <Text style={styles.checkoutBtnText}>
                    {t('store.placeOrder')}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f8f8' },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 60, backgroundColor: '#fff' },
  headerTitle: { fontSize: 22, fontWeight: '700', color: '#1a1a1a' },
  cartBtn: { backgroundColor: '#E1F5EE', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  cartBtnText: { fontSize: 16, color: '#1D9E75', fontWeight: '600' },

  categories: { backgroundColor: '#fff', maxHeight: 42, borderBottomWidth: 0.5, borderBottomColor: '#eee' },
  catBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: '#eee', backgroundColor: '#f8f8f8' },
  catBtnActive: { backgroundColor: '#1D9E75', borderColor: '#1D9E75' },
  catText: { fontSize: 12, color: '#888', fontWeight: '500' },
  catTextActive: { color: '#fff' },

  products: { flex: 1 },
  productsGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: 12, gap: 12 },
  emptyProducts: { width: '100%', textAlign: 'center', color: '#888', paddingVertical: 40, fontSize: 14 },
  productCard: { width: '47%', backgroundColor: '#fff', borderRadius: 16, padding: 14, alignItems: 'center', elevation: 2 },

  imageBox: { backgroundColor: '#E1F5EE', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginBottom: 12 },

  productName: { fontSize: 13, fontWeight: '700', color: '#1a1a1a', textAlign: 'center', marginBottom: 4 },
  productCategory: { fontSize: 11, color: '#888', textAlign: 'center', marginBottom: 8 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginBottom: 12 },
  productPrice: { fontSize: 16, fontWeight: '700', color: '#1D9E75' },
  oldPrice: { fontSize: 12, color: '#aaa', textDecorationLine: 'line-through' },

  addBtn: { backgroundColor: '#1D9E75', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, width: '100%', alignItems: 'center' },
  addBtnText: { color: '#fff', fontSize: 12, fontWeight: '600' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40, maxHeight: '90%' },
  modalClose: { alignSelf: 'flex-end', padding: 4 },
  modalCloseText: { fontSize: 18, color: '#888' },
  modalImageWrap: { alignItems: 'center', marginBottom: 16 },
  modalName: { fontSize: 22, fontWeight: '700', color: '#1a1a1a', marginBottom: 4 },
  modalCategory: { fontSize: 13, color: '#888', marginBottom: 12 },
  modalDesc: { fontSize: 15, color: '#444', lineHeight: 22, marginBottom: 16 },

  infoBox: { backgroundColor: '#F6F7F9', borderRadius: 12, padding: 12, marginBottom: 12 },
  infoTitle: { fontSize: 13, fontWeight: '700', color: '#1D9E75', marginBottom: 6 },
  infoText: { fontSize: 13, color: '#475467', lineHeight: 20 },
  warningBox: { backgroundColor: '#FFF7E6', borderRadius: 12, padding: 12, marginBottom: 12 },
  warningTitle: { fontSize: 13, fontWeight: '700', color: '#B45309', marginBottom: 6 },
  warningText: { fontSize: 12, color: '#92400E', lineHeight: 18 },

  modalTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
  tag: { backgroundColor: '#E1F5EE', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  tagText: { fontSize: 12, color: '#1D9E75' },

  modalFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  modalPrice: { fontSize: 24, fontWeight: '700', color: '#1D9E75' },
  modalOldPrice: { fontSize: 13, color: '#aaa', textDecorationLine: 'line-through', marginTop: 2 },
  modalAddBtn: { backgroundColor: '#1D9E75', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 },
  modalAddBtnText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  pointsNote: { fontSize: 12, color: '#888', textAlign: 'center', marginTop: 8 },

  emptyCart: { textAlign: 'center', color: '#888', marginVertical: 32, fontSize: 15 },
  cartItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 0.5, borderBottomColor: '#eee' },
  cartItemName: { fontSize: 14, fontWeight: '600', color: '#1a1a1a' },
  cartItemPrice: { fontSize: 13, color: '#888', marginTop: 2 },
  cartTotal: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 16 },
  cartTotalLabel: { fontSize: 16, fontWeight: '600', color: '#1a1a1a' },
  cartTotalValue: { fontSize: 20, fontWeight: '700', color: '#1D9E75' },
  checkoutBtn: { backgroundColor: '#1D9E75', paddingVertical: 16, borderRadius: 12, alignItems: 'center', marginTop: 8 },
  checkoutBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
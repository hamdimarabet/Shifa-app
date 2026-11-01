import { useEffect, useRef, useState } from 'react';
import {
  View, Text, Image, ScrollView, TouchableOpacity,
  StyleSheet, Dimensions, Linking, ActivityIndicator
} from 'react-native';
import { supabase } from '../lib/supabase';
import { useLanguage } from '../context/LanguageContext';

/*
 * Shows the promotional images and videos the client manages
 * from the admin dashboard (table: shifa_media).
 *
 * Renders nothing at all when the table is empty, so the Home
 * screen stays clean until the client adds content.
 *
 * Videos are opened in the device's browser / YouTube app rather than
 * embedded, which avoids adding a video library to the build.
 */

const { width } = Dimensions.get('window');
const CARD_WIDTH = width - 48;
const AUTO_SCROLL_MS = 5000;

export default function MediaCarousel() {
  const { t, isRTL, language } = useLanguage();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef(null);
  const indexRef = useRef(0);

  useEffect(() => {
    fetchMedia();
  }, []);

  /* Gentle auto-advance so the client's offers get seen. */
  useEffect(() => {
    if (items.length <= 1) return;

    const timer = setInterval(() => {
      const next = (indexRef.current + 1) % items.length;
      indexRef.current = next;
      setActiveIndex(next);
      scrollRef.current?.scrollTo({
        x: next * (CARD_WIDTH + 12),
        animated: true,
      });
    }, AUTO_SCROLL_MS);

    return () => clearInterval(timer);
  }, [items.length]);

  const fetchMedia = async () => {
    try {
      const { data, error } = await supabase
        .from('shifa_media')
        .select('*')
        .eq('active', true)
        .order('sort_order', { ascending: true });

      if (!error && data) setItems(data);
    } catch (error) {
      console.log('MEDIA FETCH ERROR:', error);
    } finally {
      setLoading(false);
    }
  };

  const field = (item, name) =>
    item?.[`${name}_${language}`] || item?.[`${name}_en`] || '';

  const openLink = (item) => {
    const url = item.video_url || item.link_url;
    if (!url) return;
    Linking.openURL(url).catch(err => console.log('LINK ERROR:', err));
  };

  const onScrollEnd = (event) => {
    const index = Math.round(
      event.nativeEvent.contentOffset.x / (CARD_WIDTH + 12)
    );
    indexRef.current = index;
    setActiveIndex(index);
  };

  /* Nothing to show yet — stay out of the way. */
  if (loading) {
    return (
      <View style={styles.loadingBox}>
        <ActivityIndicator size="small" color="#1D9E75" />
      </View>
    );
  }

  if (items.length === 0) return null;

  const rtlText = { textAlign: isRTL ? 'right' : 'left' };

  return (
    <View style={styles.wrapper}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, rtlText]}>{t('media.title')}</Text>
          <Text style={[styles.subtitle, rtlText]}>{t('media.subtitle')}</Text>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled={false}
        snapToInterval={CARD_WIDTH + 12}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        onMomentumScrollEnd={onScrollEnd}
      >
        {items.map(item => {
          const isVideo = item.type === 'video' || Boolean(item.video_url);
          const hasLink = Boolean(item.video_url || item.link_url);
          const title = field(item, 'title');
          const subtitle = field(item, 'subtitle');

          return (
            <TouchableOpacity
              key={item.id}
              style={styles.card}
              activeOpacity={hasLink ? 0.85 : 1}
              onPress={() => openLink(item)}
              disabled={!hasLink}
            >
              {item.image_url ? (
                <Image
                  source={{ uri: item.image_url }}
                  style={styles.image}
                  resizeMode={isVideo ? 'contain' : 'cover'}
                />
              ) : (
                <View style={[styles.image, styles.imagePlaceholder]}>
                  <Text style={styles.placeholderEmoji}>
                    {isVideo ? '🎬' : '🌿'}
                  </Text>
                </View>
              )}

              {isVideo ? (
                <View style={styles.playOverlay}>
                  <View style={styles.playCircle}>
                    <Text style={styles.playIcon}>▶</Text>
                  </View>
                </View>
              ) : null}

              {(title || subtitle) ? (
                <View style={styles.caption}>
                  {title ? (
                    <Text style={[styles.cardTitle, rtlText]} numberOfLines={1}>
                      {title}
                    </Text>
                  ) : null}
                  {subtitle ? (
                    <Text style={[styles.cardSubtitle, rtlText]} numberOfLines={2}>
                      {subtitle}
                    </Text>
                  ) : null}
                  {hasLink ? (
                    <Text style={styles.cardAction}>
                      {isVideo ? t('media.watch') : t('media.learnMore')}
                      {isRTL ? ' ←' : ' →'}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {items.length > 1 ? (
        <View style={styles.dots}>
          {items.map((item, index) => (
            <View
              key={item.id}
              style={[styles.dot, index === activeIndex && styles.dotActive]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: 12 },
  loadingBox: { paddingVertical: 20, alignItems: 'center' },
  header: { paddingHorizontal: 20, marginBottom: 12 },
  title: { fontSize: 16, fontWeight: '700', color: '#101828' },
  subtitle: { fontSize: 12, color: '#8A94A6', marginTop: 2 },
  scrollContent: { paddingHorizontal: 16, gap: 12 },
  card: {
    width: CARD_WIDTH,
    backgroundColor: '#fff',
    borderRadius: 18,
    overflow: 'hidden',
  },
  image: { width: '100%', height: 170, backgroundColor: '#000' },
  imagePlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#E1F5EE' },
  placeholderEmoji: { fontSize: 44 },
  playOverlay: {
    position: 'absolute',
    top: 0, left: 0, right: 0, height: 170,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  playCircle: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center', justifyContent: 'center',
  },
  playIcon: { fontSize: 20, color: '#1D9E75', marginLeft: 3 },
  caption: { padding: 14 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#101828' },
  cardSubtitle: { fontSize: 12, color: '#8A94A6', marginTop: 3, lineHeight: 17 },
  cardAction: { fontSize: 12, fontWeight: '700', color: '#1D9E75', marginTop: 8 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D0D5DD' },
  dotActive: { backgroundColor: '#1D9E75', width: 18 },
});
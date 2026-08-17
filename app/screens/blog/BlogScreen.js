import { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, Modal
} from 'react-native';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../context/LanguageContext';

/*
 * Articles live in the blog_articles table with one column per language
 * (title_ar / title_fr / title_en and so on), so the client can write
 * real content per language from the admin dashboard without a code change.
 *
 * If the table is empty or unreachable, the screen falls back to the
 * six original articles below so it never renders blank.
 */

const CATEGORY_IDS = [
  'Weight Loss', 'Detox', 'Nutrition', 'Fitness', 'Wellness', 'Digestive Health',
];

const CATEGORY_LABELS = {
  'Weight Loss': { ar: 'إنقاص الوزن', fr: 'Perte de poids', en: 'Weight loss' },
  Detox: { ar: 'ديتوكس', fr: 'Détox', en: 'Detox' },
  Nutrition: { ar: 'التغذية', fr: 'Nutrition', en: 'Nutrition' },
  Fitness: { ar: 'اللياقة', fr: 'Fitness', en: 'Fitness' },
  Wellness: { ar: 'الرفاهة', fr: 'Bien-être', en: 'Wellness' },
  'Digestive Health': { ar: 'صحة الهضم', fr: 'Digestion', en: 'Digestive health' },
};

const FALLBACK_ARTICLES = [
  {
    id: 'f1',
    category: 'Weight Loss',
    emoji: '🔥',
    read_minutes: 5,
    title_en: 'How to Lose Weight the Healthy Way',
    summary_en: 'Science-backed strategies for sustainable weight loss without crash diets.',
    content_en: `Losing weight doesn't have to mean starving yourself.

1. EAT MORE PROTEIN
Protein keeps you full longer and boosts metabolism. Aim for 25-30% of your calories from protein.

2. CUT REFINED CARBS
Replace white bread, pasta and sugar with whole grains, vegetables and fruits.

3. DRINK MORE WATER
Water before meals reduces hunger. Aim for 2-3 litres per day.

4. MOVE EVERY DAY
A 30-minute walk daily makes a real difference. Consistency beats intensity.

5. SLEEP 7-9 HOURS
Poor sleep disrupts hunger hormones and increases cravings.

Small consistent changes lead to big results over time.`,
  },
  {
    id: 'f2',
    category: 'Detox',
    emoji: '🌿',
    read_minutes: 4,
    title_en: 'The Power of Liver Detox',
    summary_en: 'Your liver processes everything you eat. Here is how to keep it healthy.',
    content_en: `Your liver processes nutrients, filters toxins and produces bile for digestion.

1. REDUCE ALCOHOL
Even moderate consumption puts stress on the liver.

2. EAT LIVER-FRIENDLY FOODS
Garlic, beets, leafy greens, olive oil and green tea support liver function.

3. STAY HYDRATED
Water helps flush toxins more efficiently.

4. EXERCISE REGULARLY
Physical activity reduces liver fat and inflammation.

5. AVOID PROCESSED FOODS
Trans fats and excessive sugar contribute to fatty liver disease.

A healthy liver means better energy and improved overall health.`,
  },
  {
    id: 'f3',
    category: 'Nutrition',
    emoji: '⏰',
    read_minutes: 6,
    title_en: 'Intermittent Fasting: Complete Guide',
    summary_en: 'Everything you need to know about intermittent fasting and how to start.',
    content_en: `Intermittent fasting cycles between periods of fasting and eating.

POPULAR METHODS
16/8: fast 16 hours, eat within an 8-hour window.
5:2: eat normally 5 days, restrict to 500-600 calories on 2 days.
Eat-Stop-Eat: a 24-hour fast once or twice per week.

BENEFITS
Weight and fat loss, improved insulin sensitivity, reduced inflammation.

HOW TO START
Choose your method, start gradually with 12 hours, stay hydrated, and break your fast with nutritious food.

Consult your doctor before starting if you have any medical condition.`,
  },
  {
    id: 'f4',
    category: 'Fitness',
    emoji: '💪',
    read_minutes: 5,
    title_en: 'Building Muscle: Nutrition Guide',
    summary_en: 'What to eat before and after workouts to maximise growth and recovery.',
    content_en: `Building muscle requires the right nutrition as much as the right training.

PROTEIN
Aim for 1.6-2.2g per kg of bodyweight, spread across 4-5 meals.

BEST SOURCES
Chicken breast, eggs, Greek yogurt, tuna, salmon, legumes.

PRE-WORKOUT
Eat 1-2 hours before: complex carbs, moderate protein, low fat.

POST-WORKOUT
Within 30-60 minutes: fast protein and fast carbs.

CALORIES
A slight surplus of 200-300 calories supports muscle growth.

HYDRATION
At least 3 litres of water daily.`,
  },
  {
    id: 'f5',
    category: 'Wellness',
    emoji: '😴',
    read_minutes: 4,
    title_en: 'Sleep and Weight Loss Connection',
    summary_en: 'Poor sleep quietly sabotages weight loss. Here is why and how to fix it.',
    content_en: `Sleep matters as much as diet and exercise.

HOW POOR SLEEP AFFECTS WEIGHT
It raises hunger hormones, lowers satiety hormones, increases cortisol and reduces willpower.

HOW MUCH DO YOU NEED
Adults need 7-9 hours. Consistently under 6 hours is linked to obesity and diabetes.

TIPS
Keep a consistent schedule, keep the room cool and dark, avoid screens an hour before bed, no caffeine after 2pm, and avoid alcohol.

If weight loss has stalled despite good diet and exercise, sleep may be the missing piece.`,
  },
  {
    id: 'f6',
    category: 'Digestive Health',
    emoji: '🦠',
    read_minutes: 5,
    title_en: 'Gut Health: Your Second Brain',
    summary_en: 'Your gut affects everything from mood to immunity. Learn how to care for it.',
    content_en: `Your gut contains trillions of bacteria that influence your health.

THE GUT-BRAIN CONNECTION
The gut has over 100 million neurons and produces most of the body's serotonin.

SIGNS OF POOR GUT HEALTH
Bloating, irregular digestion, food intolerances, fatigue, skin problems.

HOW TO IMPROVE IT
Eat more fibre, add fermented foods, avoid unnecessary antibiotics, reduce stress, stay hydrated, and consider probiotics.`,
  },
];

export default function BlogScreen({ navigation }) {
  const { t, isRTL, language } = useLanguage();

  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedArticle, setSelectedArticle] = useState(null);
  const [category, setCategory] = useState('All');

  useEffect(() => {
    fetchArticles();
  }, []);

  const fetchArticles = async () => {
    try {
      const { data, error } = await supabase
        .from('blog_articles')
        .select('*')
        .eq('published', true)
        .order('created_at', { ascending: false });

      if (error || !data || data.length === 0) {
        setArticles(FALLBACK_ARTICLES);
      } else {
        setArticles(data);
      }
    } catch (error) {
      console.log('BLOG FETCH ERROR:', error);
      setArticles(FALLBACK_ARTICLES);
    } finally {
      setLoading(false);
    }
  };

  /* Reads the column for the active language, falling back to English. */
  const field = (article, name) =>
    article?.[`${name}_${language}`] || article?.[`${name}_en`] || '';

  const catLabel = (id) =>
    id === 'All'
      ? t('store.all')
      : (CATEGORY_LABELS[id]?.[language] || CATEGORY_LABELS[id]?.en || id);

  const filtered = category === 'All'
    ? articles
    : articles.filter(a => a.category === category);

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
        <Text style={[styles.headerTitle, rtlText]}>{t('blog.title')}</Text>
        <Text style={[styles.headerSub, rtlText]}>{t('blog.headerSub')}</Text>
      </View>

      {/* Categories */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.categories}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      >
        {['All', ...CATEGORY_IDS].map(cat => (
          <TouchableOpacity
            key={cat}
            style={[styles.catBtn, category === cat && styles.catBtnActive]}
            onPress={() => setCategory(cat)}
          >
            <Text style={[styles.catText, category === cat && styles.catTextActive]}>
              {catLabel(cat)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Articles */}
      <ScrollView
        style={styles.list}
        contentContainerStyle={{ padding: 16, gap: 12 }}
        showsVerticalScrollIndicator={false}
      >
        {filtered.map(article => (
          <TouchableOpacity
            key={article.id}
            style={styles.articleCard}
            onPress={() => setSelectedArticle(article)}
          >
            <View style={styles.articleEmoji}>
              <Text style={{ fontSize: 28 }}>{article.emoji || '📄'}</Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.articleCategory}>
                {catLabel(article.category)}
              </Text>
              <Text style={[styles.articleTitle, rtlText]} numberOfLines={2}>
                {field(article, 'title')}
              </Text>
              <Text style={[styles.articleSummary, rtlText]} numberOfLines={2}>
                {field(article, 'summary')}
              </Text>
              <Text style={styles.readTime}>
                {article.read_minutes || 5} {t('blog.minRead')}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
        <View style={{ height: 20 }} />
      </ScrollView>

      {/* Article detail */}
      <Modal
        visible={!!selectedArticle}
        animationType="slide"
        onRequestClose={() => setSelectedArticle(null)}
      >
        <View style={styles.articleModal}>
          <View style={styles.articleModalHeader}>
            <TouchableOpacity onPress={() => setSelectedArticle(null)}>
              <Text style={styles.backBtn}>
                {isRTL ? '→' : '←'} {t('common.back')}
              </Text>
            </TouchableOpacity>
            <Text style={styles.articleModalCategory}>
              {catLabel(selectedArticle?.category)}
            </Text>
          </View>

          <ScrollView
            style={styles.articleModalContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={{ fontSize: 56, textAlign: 'center', marginBottom: 16 }}>
              {selectedArticle?.emoji || '📄'}
            </Text>

            <Text style={[styles.articleModalTitle, rtlText]}>
              {field(selectedArticle, 'title')}
            </Text>

            <Text style={styles.readTime}>
              {selectedArticle?.read_minutes || 5} {t('blog.minRead')}
            </Text>

            <Text style={[styles.articleModalBody, rtlText]}>
              {field(selectedArticle, 'content')}
            </Text>

            <View style={{ height: 40 }} />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f8f8' },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { padding: 24, paddingTop: 60, backgroundColor: '#fff' },
  headerTitle: { fontSize: 24, fontWeight: '700', color: '#1a1a1a' },
  headerSub: { fontSize: 14, color: '#888', marginTop: 4 },
  categories: { backgroundColor: '#fff', maxHeight: 52, borderBottomWidth: 0.5, borderBottomColor: '#eee' },
  catBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: '#eee', backgroundColor: '#f8f8f8' },
  catBtnActive: { backgroundColor: '#1D9E75', borderColor: '#1D9E75' },
  catText: { fontSize: 12, color: '#888', fontWeight: '500' },
  catTextActive: { color: '#fff' },
  list: { flex: 1 },
  articleCard: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 16, padding: 16, gap: 12, elevation: 1 },
  articleEmoji: { width: 56, height: 56, borderRadius: 16, backgroundColor: '#E1F5EE', alignItems: 'center', justifyContent: 'center' },
  articleCategory: { fontSize: 11, color: '#1D9E75', fontWeight: '600', marginBottom: 4 },
  articleTitle: { fontSize: 14, fontWeight: '700', color: '#1a1a1a', marginBottom: 6, lineHeight: 20 },
  articleSummary: { fontSize: 12, color: '#888', lineHeight: 18, marginBottom: 8 },
  readTime: { fontSize: 11, color: '#aaa' },
  articleModal: { flex: 1, backgroundColor: '#fff' },
  articleModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, paddingTop: 60, borderBottomWidth: 0.5, borderBottomColor: '#eee' },
  backBtn: { fontSize: 15, color: '#1D9E75', fontWeight: '500' },
  articleModalCategory: { fontSize: 13, color: '#1D9E75', fontWeight: '600' },
  articleModalContent: { flex: 1, padding: 24 },
  articleModalTitle: { fontSize: 24, fontWeight: '700', color: '#1a1a1a', marginBottom: 8, lineHeight: 32 },
  articleModalBody: { fontSize: 15, color: '#444', lineHeight: 26, marginTop: 20 },
});
import { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, ActivityIndicator, Image, Alert
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../../lib/supabase';
import { useLanguage } from '../../context/LanguageContext';

/* Tells the vision model which language to write its text fields in. */
const LANGUAGE_NAME = {
  ar: 'Arabic',
  fr: 'French',
  en: 'English',
};

export default function MealScreen({ navigation }) {
  const { t, isRTL, language } = useLanguage();

  const [image, setImage] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);

  const goBack = () => {
    if (navigation?.canGoBack()) {
      navigation.goBack();
    } else {
      navigation?.navigate('Home');
    }
  };

  const pickImage = async (fromCamera) => {
    const permission = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(t('meal.permissionNeeded'), t('meal.permissionMessage'));
      return;
    }

    const result = fromCamera
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.5,
          base64: true,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.5,
          base64: true,
        });

    if (!result.canceled) {
      setImage(result.assets[0]);
      setAnalysis(null);
      analyzeMeal(result.assets[0]);
    }
  };

  const analyzeMeal = async (imageAsset) => {
    setLoading(true);

    try {
      const base64 = imageAsset.base64;

      if (!base64) {
        Alert.alert(t('common.error'), t('common.tryAgain'));
        setLoading(false);
        return;
      }

      const outputLanguage = LANGUAGE_NAME[language] || 'English';

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.EXPO_PUBLIC_OPENAI_KEY}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o',
          max_tokens: 1000,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image_url',
                  image_url: {
                    url: `data:image/jpeg;base64,${base64}`,
                    detail: 'low',
                  },
                },
                {
                  type: 'text',
                  text: `Look at this image carefully.

If you see ANY food, meal, drink, fruit or vegetable, return ONLY this JSON:
{
  "is_food": true,
  "meal_name": "name of what you see",
  "calories": 400,
  "protein": 20,
  "carbs": 45,
  "fat": 15,
  "fiber": 5,
  "ingredients": ["item1", "item2"],
  "health_score": 7,
  "health_note": "brief health note",
  "recommendation": "one practical tip"
}

If it is clearly NOT food, return ONLY:
{
  "is_food": false,
  "meal_name": "",
  "calories": 0,
  "protein": 0,
  "carbs": 0,
  "fat": 0,
  "fiber": 0,
  "ingredients": [],
  "health_score": 0,
  "health_note": "",
  "recommendation": ""
}

Write meal_name, ingredients, health_note and recommendation in ${outputLanguage}.
Return ONLY the JSON object. No explanation. No markdown.`
                }
              ],
            }
          ],
        }),
      });

      const data = await response.json();

      if (data.error) {
        console.log('OPENAI ERROR:', data.error);
        Alert.alert(t('common.error'), data.error.message);
        setLoading(false);
        return;
      }

      const text = data.choices?.[0]?.message?.content || '{}';

      let result;
      try {
        const clean = text.replace(/```json/g, '').replace(/```/g, '').trim();
        const jsonMatch = clean.match(/\{[\s\S]*\}/);
        result = JSON.parse(jsonMatch ? jsonMatch[0] : clean);
      } catch (error) {
        console.log('PARSE ERROR:', error, text);
        Alert.alert(t('common.error'), t('common.tryAgain'));
        setLoading(false);
        return;
      }

      if (result.is_food === false) {
        Alert.alert(`🚫 ${t('meal.notFood')}`, t('meal.notFoodMessage'));
        setImage(null);
        setLoading(false);
        return;
      }

      setAnalysis(result);
      setHistory(prev => [
        { ...result, image: imageAsset.uri, time: new Date() },
        ...prev.slice(0, 4),
      ]);
      await addPoints();

    } catch (error) {
      console.log('MEAL ANALYSIS ERROR:', error);
      Alert.alert(t('common.error'), t('common.tryAgain'));
    }

    setLoading(false);
  };

  const addPoints = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: loyalty } = await supabase
        .from('loyalty')
        .select('points')
        .eq('id', user.id)
        .single();

      await supabase
        .from('loyalty')
        .update({ points: (loyalty?.points || 0) + 50 })
        .eq('id', user.id);
    } catch (error) {
      console.log('ADD POINTS ERROR:', error);
    }
  };

  const healthColor = (score) => {
    if (score >= 8) return '#1D9E75';
    if (score >= 6) return '#F59E0B';
    return '#EF4444';
  };

  const rtlText = { textAlign: isRTL ? 'right' : 'left' };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <View style={styles.backBtnInner}>
            <Text style={styles.backArrow}>{language === 'ar' ? '›' : '‹'}</Text>
            <Text style={styles.backText}>
              {language === 'ar' ? 'رجوع' : language === 'fr' ? 'Retour' : 'Back'}
            </Text>
          </View>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, rtlText, { marginTop: 10 }]}>{t('meal.title')}</Text>
        <Text style={[styles.headerSub, rtlText]}>{t('meal.headerSub')}</Text>
      </View>

      {/* Scan buttons */}
      <View style={styles.scanButtons}>
        <TouchableOpacity style={styles.scanBtn} onPress={() => pickImage(true)}>
          <Text style={styles.scanBtnEmoji}>📸</Text>
          <Text style={styles.scanBtnTextPrimary}>{t('meal.takePhoto')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.scanBtn, styles.scanBtnSecondary]}
          onPress={() => pickImage(false)}
        >
          <Text style={styles.scanBtnEmoji}>🖼️</Text>
          <Text style={styles.scanBtnText}>{t('meal.fromGallery')}</Text>
        </TouchableOpacity>
      </View>

      {/* Points reminder */}
      <View style={styles.pointsReminder}>
        <Text style={styles.pointsReminderText}>{t('meal.earnScan')}</Text>
      </View>

      {/* Image preview */}
      {image ? (
        <View style={styles.imageContainer}>
          <Image source={{ uri: image.uri }} style={styles.mealImage} />
          {loading ? (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color="#fff" />
              <Text style={styles.loadingText}>{t('meal.analyzing')}</Text>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>🍽️</Text>
          <Text style={styles.emptyTitle}>{t('meal.snapYourMeal')}</Text>
          <Text style={styles.emptyDesc}>{t('meal.snapDesc')}</Text>
        </View>
      )}

      {/* Analysis */}
      {analysis && !loading ? (
        <View style={styles.analysisContainer}>

          <View style={styles.mealHeader}>
            <Text style={[styles.mealName, rtlText]} numberOfLines={2}>
              {analysis.meal_name}
            </Text>
            <View
              style={[
                styles.healthScore,
                { backgroundColor: healthColor(analysis.health_score) },
              ]}
            >
              <Text style={styles.healthScoreText}>{analysis.health_score}/10</Text>
            </View>
          </View>

          <View style={styles.caloriesCard}>
            <Text style={styles.caloriesValue}>{analysis.calories}</Text>
            <Text style={styles.caloriesLabel}>{t('meal.calories')}</Text>
          </View>

          <View style={styles.macrosRow}>
            <View style={styles.macroCard}>
              <Text style={styles.macroValue}>{analysis.protein}g</Text>
              <Text style={styles.macroLabel}>{t('meal.protein')}</Text>
              <View style={[styles.macroBar, { backgroundColor: '#3B82F6' }]} />
            </View>
            <View style={styles.macroCard}>
              <Text style={styles.macroValue}>{analysis.carbs}g</Text>
              <Text style={styles.macroLabel}>{t('meal.carbs')}</Text>
              <View style={[styles.macroBar, { backgroundColor: '#F59E0B' }]} />
            </View>
            <View style={styles.macroCard}>
              <Text style={styles.macroValue}>{analysis.fat}g</Text>
              <Text style={styles.macroLabel}>{t('meal.fat')}</Text>
              <View style={[styles.macroBar, { backgroundColor: '#EF4444' }]} />
            </View>
            <View style={styles.macroCard}>
              <Text style={styles.macroValue}>{analysis.fiber}g</Text>
              <Text style={styles.macroLabel}>{t('meal.fiber')}</Text>
              <View style={[styles.macroBar, { backgroundColor: '#1D9E75' }]} />
            </View>
          </View>

          {(analysis.ingredients || []).length > 0 ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, rtlText]}>
                {t('meal.detectedIngredients')}
              </Text>
              <View style={styles.ingredientsRow}>
                {analysis.ingredients.map((ing, i) => (
                  <View key={i} style={styles.ingredientTag}>
                    <Text style={styles.ingredientText}>{ing}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {analysis.health_note ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, rtlText]}>
                {t('meal.healthAssessment')}
              </Text>
              <Text style={[styles.healthNote, rtlText]}>{analysis.health_note}</Text>
            </View>
          ) : null}

          {analysis.recommendation ? (
            <View style={[styles.section, styles.recommendationCard]}>
              <Text style={[styles.recommendationTitle, rtlText]}>
                💡 {t('meal.shifaTip')}
              </Text>
              <Text style={[styles.recommendationText, rtlText]}>
                {analysis.recommendation}
              </Text>
            </View>
          ) : null}

          <View style={styles.pointsEarned}>
            <Text style={styles.pointsEarnedText}>{t('meal.pointsEarnedScan')}</Text>
          </View>
        </View>
      ) : null}

      {/* History */}
      {history.length > 0 ? (
        <View style={styles.historySection}>
          <Text style={[styles.sectionTitle, rtlText]}>{t('meal.recentScans')}</Text>
          {history.map((item, i) => (
            <View key={i} style={styles.historyItem}>
              <Image source={{ uri: item.image }} style={styles.historyImage} />
              <View style={{ flex: 1 }}>
                <Text style={styles.historyName} numberOfLines={1}>
                  {item.meal_name}
                </Text>
                <Text style={styles.historyCalories}>
                  {item.calories} {t('meal.cal')}
                </Text>
              </View>
              <View
                style={[
                  styles.historyScore,
                  { backgroundColor: healthColor(item.health_score) },
                ]}
              >
                <Text style={styles.historyScoreText}>{item.health_score}/10</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f8f8' },
  header: { padding: 24, paddingTop: 60, backgroundColor: '#fff' },
  backBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E8F8F2',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    alignSelf: 'flex-start',
    marginBottom: 10,
  },
  backArrow: { fontSize: 22, color: '#1D9E75', fontWeight: '700', lineHeight: 24 },
  backText: { fontSize: 15, fontWeight: '700', color: '#1D9E75' },
  headerTitle: { fontSize: 24, fontWeight: '700', color: '#1a1a1a' },
  headerSub: { fontSize: 14, color: '#888', marginTop: 4 },
  scanButtons: { flexDirection: 'row', gap: 12, padding: 16 },
  scanBtn: { flex: 1, backgroundColor: '#1D9E75', borderRadius: 16, padding: 20, alignItems: 'center' },
  scanBtnSecondary: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#1D9E75' },
  scanBtnEmoji: { fontSize: 28, marginBottom: 8 },
  scanBtnTextPrimary: { fontSize: 14, fontWeight: '600', color: '#fff' },
  scanBtnText: { fontSize: 14, fontWeight: '600', color: '#1D9E75' },
  pointsReminder: { marginHorizontal: 16, backgroundColor: '#E1F5EE', borderRadius: 12, padding: 12, marginBottom: 8 },
  pointsReminderText: { fontSize: 13, color: '#1D9E75', fontWeight: '500', textAlign: 'center' },
  imageContainer: { margin: 16, borderRadius: 16, overflow: 'hidden', position: 'relative' },
  mealImage: { width: '100%', height: 220, borderRadius: 16 },
  loadingOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  loadingText: { color: '#fff', marginTop: 12, fontSize: 14, fontWeight: '500' },
  emptyState: { margin: 16, backgroundColor: '#fff', borderRadius: 16, padding: 40, alignItems: 'center' },
  emptyEmoji: { fontSize: 56, marginBottom: 16 },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: '#1a1a1a', marginBottom: 8, textAlign: 'center' },
  emptyDesc: { fontSize: 14, color: '#888', textAlign: 'center', lineHeight: 22 },
  analysisContainer: { margin: 16, gap: 12 },
  mealHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', padding: 16, borderRadius: 16, gap: 10 },
  mealName: { fontSize: 18, fontWeight: '700', color: '#1a1a1a', flex: 1 },
  healthScore: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  healthScoreText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  caloriesCard: { backgroundColor: '#1D9E75', borderRadius: 16, padding: 24, alignItems: 'center' },
  caloriesValue: { fontSize: 64, fontWeight: '700', color: '#fff' },
  caloriesLabel: { fontSize: 16, color: 'rgba(255,255,255,0.85)' },
  macrosRow: { flexDirection: 'row', gap: 8 },
  macroCard: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 12, alignItems: 'center' },
  macroValue: { fontSize: 18, fontWeight: '700', color: '#1a1a1a', marginBottom: 4 },
  macroLabel: { fontSize: 10, color: '#888', marginBottom: 8, textAlign: 'center' },
  macroBar: { height: 4, width: '100%', borderRadius: 2 },
  section: { backgroundColor: '#fff', borderRadius: 16, padding: 16 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#1a1a1a', marginBottom: 12 },
  ingredientsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ingredientTag: { backgroundColor: '#E1F5EE', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  ingredientText: { fontSize: 12, color: '#1D9E75' },
  healthNote: { fontSize: 14, color: '#444', lineHeight: 22 },
  recommendationCard: { backgroundColor: '#E1F5EE' },
  recommendationTitle: { fontSize: 15, fontWeight: '700', color: '#1D9E75', marginBottom: 8 },
  recommendationText: { fontSize: 14, color: '#1D9E75', lineHeight: 22 },
  pointsEarned: { backgroundColor: '#FFF9E6', borderRadius: 12, padding: 14, alignItems: 'center' },
  pointsEarnedText: { fontSize: 14, color: '#F59E0B', fontWeight: '600', textAlign: 'center' },
  historySection: { margin: 16, marginTop: 0, backgroundColor: '#fff', borderRadius: 16, padding: 16 },
  historyItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: '#f0f0f0' },
  historyImage: { width: 48, height: 48, borderRadius: 10 },
  historyName: { fontSize: 14, fontWeight: '600', color: '#1a1a1a', marginBottom: 2 },
  historyCalories: { fontSize: 12, color: '#888' },
  historyScore: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  historyScoreText: { color: '#fff', fontSize: 12, fontWeight: '600' },
});
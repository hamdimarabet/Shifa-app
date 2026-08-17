import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
  } from 'react';
  import { supabase } from '../lib/supabase';
  import { LANGUAGES, translate } from '../lib/i18n';
  
  const LanguageContext = createContext({});
  
  export function LanguageProvider({ children }) {
    const [language, setLanguageState] = useState('ar');
    const [ready, setReady] = useState(false);
  
    /*
     * Reads the language saved on the user's profile.
     * Called at startup and again after login or a profile change.
     */
    const loadLanguage = useCallback(async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          setReady(true);
          return;
        }
  
        const { data } = await supabase
          .from('user_profiles')
          .select('language')
          .eq('id', user.id)
          .single();
  
        if (data?.language) {
          setLanguageState(data.language);
        }
      } catch (error) {
        console.log('LANGUAGE LOAD ERROR:', error);
      } finally {
        setReady(true);
      }
    }, []);
  
    useEffect(() => {
      loadLanguage();
  
      /*
       * Re-read the language whenever the auth state changes,
       * so logging in as a different user picks up their setting.
       */
      const { data: listener } = supabase.auth.onAuthStateChange(() => {
        loadLanguage();
      });
  
      return () => listener?.subscription?.unsubscribe();
    }, [loadLanguage]);
  
    /*
     * Changes the language immediately and saves it to the profile.
     */
    const setLanguage = useCallback(async (newLanguage) => {
      setLanguageState(newLanguage);
  
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
  
        await supabase
          .from('user_profiles')
          .update({ language: newLanguage })
          .eq('id', user.id);
      } catch (error) {
        console.log('LANGUAGE SAVE ERROR:', error);
      }
    }, []);
  
    const value = useMemo(() => {
      const isRTL = LANGUAGES.find(l => l.id === language)?.rtl || false;
  
      return {
        language,
        setLanguage,
        refreshLanguage: loadLanguage,
        ready,
        isRTL,
  
        // Translate a key: t('onboarding.nameTitle')
        t: (key, params) => translate(language, key, params),
  
        // Style helper for text direction
        textAlign: isRTL ? 'right' : 'left',
        writingDirection: isRTL ? 'rtl' : 'ltr',
      };
    }, [language, setLanguage, loadLanguage, ready]);
  
    return (
      <LanguageContext.Provider value={value}>
        {children}
      </LanguageContext.Provider>
    );
  }
  
  export const useLanguage = () => useContext(LanguageContext);
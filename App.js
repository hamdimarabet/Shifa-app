import 'react-native-gesture-handler';
import { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { UserProvider } from './app/context/UserContext';
import { LanguageProvider } from './app/context/LanguageContext';
import OnboardingNavigator from './app/navigation/OnboardingNavigator';
import { startAppTimeTracking } from './app/lib/loyalty';

export default function App() {
  // Loyalty points once a day after 15 minutes in the app.
  useEffect(() => startAppTimeTracking(), []);

  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <UserProvider>
          <NavigationContainer>
            <OnboardingNavigator />
          </NavigationContainer>
        </UserProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}
import 'react-native-gesture-handler';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { UserProvider } from './app/context/UserContext';
import { LanguageProvider } from './app/context/LanguageContext';
import OnboardingNavigator from './app/navigation/OnboardingNavigator';

export default function App() {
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
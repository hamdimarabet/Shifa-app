import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import HomeScreen from '../screens/home/HomeScreen';
import StoreScreen from '../screens/store/StoreScreen';
import LoyaltyScreen from '../screens/loyalty/LoyaltyScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';
import { useLanguage } from '../context/LanguageContext';

const Tab = createBottomTabNavigator();
const icon = (name) => ({ color, focused, size }) => (
  <Ionicons name={focused ? name : `${name}-outline`} size={size ?? 24} color={color} />
);

export default function TabNavigator() {
  const insets = useSafeAreaInsets();
  const { t } = useLanguage();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#1D9E75',
        tabBarInactiveTintColor: '#aaa',
        tabBarStyle: {
          backgroundColor: '#fff',
          borderTopWidth: 0.5,
          borderTopColor: '#eee',
          paddingBottom: insets.bottom + 6,
          paddingTop: 6,
          height: 60 + insets.bottom,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500',
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{ tabBarIcon: icon('home'), tabBarLabel: t('nav.home') }}
      />
      <Tab.Screen
        name="Store"
        component={StoreScreen}
        options={{ tabBarIcon: icon('bag-handle'), tabBarLabel: t('nav.store') }}
      />
      <Tab.Screen
        name="Rewards"
        component={LoyaltyScreen}
        options={{ tabBarIcon: icon('star'), tabBarLabel: t('nav.rewards') }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ tabBarIcon: icon('person'), tabBarLabel: t('nav.profile') }}
      />
    </Tab.Navigator>
  );
}
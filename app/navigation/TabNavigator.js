import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import HomeScreen from '../screens/home/HomeScreen';
import StoreScreen from '../screens/store/StoreScreen';
import LoyaltyScreen from '../screens/loyalty/LoyaltyScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';

const Tab = createBottomTabNavigator();
const icon = (emoji) => () => <Text style={{ fontSize: 22 }}>{emoji}</Text>;

export default function TabNavigator() {
  const insets = useSafeAreaInsets();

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
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarIcon: icon('🏠'), tabBarLabel: 'Home' }} />
      <Tab.Screen name="Store" component={StoreScreen} options={{ tabBarIcon: icon('🛒'), tabBarLabel: 'Store' }} />
      <Tab.Screen name="Rewards" component={LoyaltyScreen} options={{ tabBarIcon: icon('⭐'), tabBarLabel: 'Rewards' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarIcon: icon('👤'), tabBarLabel: 'Profile' }} />
    </Tab.Navigator>
  );
}
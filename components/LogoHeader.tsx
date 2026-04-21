
import { View, StyleSheet } from 'react-native';
import { ThemedText } from './themed-text';
import { Ionicons } from '@expo/vector-icons';

export function LogoHeader() {
  return (
    <View style={styles.container}>
      <View style={styles.logo}>
        <Ionicons name="briefcase-outline" size={40} color="#2563eb" />
      </View>
      <ThemedText type="title" style={styles.title}>
        Workforce App
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
    marginTop: 8,
  },
  logo: {
    width: 40,
    height: 40,
    marginRight: 12,
  },
  title: {
    fontWeight: '700',
  },
});

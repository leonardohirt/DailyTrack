import AsyncStorage from '@react-native-async-storage/async-storage';

// Storage em memória como fallback infalível caso o módulo nativo do Expo Go falhe
const memoryStore: Record<string, string> = {};

export const SafeStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      if (AsyncStorage && typeof AsyncStorage.getItem === 'function') {
        const val = await AsyncStorage.getItem(key);
        if (val !== null) return val;
      }
    } catch (e) {
      // Ignora erro de módulo nativo do Expo Go e usa o fallback
    }
    return memoryStore[key] || null;
  },

  async setItem(key: string, value: string): Promise<void> {
    memoryStore[key] = value;
    try {
      if (AsyncStorage && typeof AsyncStorage.setItem === 'function') {
        await AsyncStorage.setItem(key, value);
      }
    } catch (e) {
      // Fallback em memória já gravou
    }
  },

  async removeItem(key: string): Promise<void> {
    delete memoryStore[key];
    try {
      if (AsyncStorage && typeof AsyncStorage.removeItem === 'function') {
        await AsyncStorage.removeItem(key);
      }
    } catch (e) {
      // Ignora
    }
  },
};

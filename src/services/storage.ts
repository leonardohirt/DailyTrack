import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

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

/**
 * Armazenamento criptografado (Keychain/Keystore via expo-secure-store) para tokens e sessão.
 * Na Web ou em ambientes sem módulo nativo, faz fallback para SafeStorage.
 */
export const SafeSecureStorage = {
  getSecureStore() {
    if (Platform.OS === 'web') return null;
    try {
      return require('expo-secure-store');
    } catch {
      return null;
    }
  },

  async getItem(key: string): Promise<string | null> {
    const store = this.getSecureStore();
    if (store) {
      try {
        return await store.getItemAsync(key);
      } catch {
        // fallback
      }
    }
    return SafeStorage.getItem(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    const store = this.getSecureStore();
    if (store) {
      try {
        await store.setItemAsync(key, value);
        return;
      } catch {
        // fallback
      }
    }
    await SafeStorage.setItem(key, value);
  },

  async removeItem(key: string): Promise<void> {
    const store = this.getSecureStore();
    if (store) {
      try {
        await store.deleteItemAsync(key);
        return;
      } catch {
        // fallback
      }
    }
    await SafeStorage.removeItem(key);
  },
};

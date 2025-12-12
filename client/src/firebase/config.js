// Firebase конфигурация
// Замените эти значения на ваши из Firebase Console
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';

// Проверяем, настроен ли Firebase
const isFirebaseConfigured = () => {
  const apiKey = process.env.REACT_APP_FIREBASE_API_KEY;
  return apiKey && apiKey !== "your-api-key" && apiKey.length > 10;
};

let app = null;
let auth = null;
let db = null;
let storage = null;

if (isFirebaseConfigured()) {
  const firebaseConfig = {
    apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
    authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN || `${process.env.REACT_APP_FIREBASE_PROJECT_ID}.firebaseapp.com`,
    projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
    storageBucket: process.env.REACT_APP_FIREBASE_STORAGE_BUCKET || `${process.env.REACT_APP_FIREBASE_PROJECT_ID}.appspot.com`,
    messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.REACT_APP_FIREBASE_APP_ID
  };

  try {
    // Инициализация Firebase
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    storage = getStorage(app);
    console.log('✅ Firebase инициализирован');
  } catch (error) {
    console.warn('⚠️ Ошибка инициализации Firebase:', error.message);
  }
} else {
  console.log('ℹ️ Firebase не настроен. Авторизация через Google недоступна.');
  console.log('💡 Для настройки см. GOOGLE_AUTH_SETUP.md');
}

// Экспорт сервисов (могут быть null если Firebase не настроен)
export { db, storage, auth };

// Автоматическая анонимная авторизация отключена
// Используем только Google авторизацию через компонент Auth
// Это предотвращает ошибки с невалидным API key при инициализации

// НЕ выполняем автоматическую анонимную авторизацию
// Она вызывает ошибки если API key невалидный или Google Auth не включен

export default app;


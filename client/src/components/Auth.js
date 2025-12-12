import React, { useState, useEffect } from 'react';
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase/config';
import './Auth.css';

// Проверяем доступность Firebase Auth
const isAuthAvailable = () => {
  return auth !== null;
};

const googleProvider = new GoogleAuthProvider();

function Auth({ onAuthChange }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthAvailable()) {
      setLoading(false);
      return;
    }

    // Слушаем изменения состояния авторизации
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
      if (onAuthChange) {
        onAuthChange(currentUser);
      }
    });

    return () => unsubscribe();
  }, [onAuthChange]);

  const handleGoogleSignIn = async () => {
    if (!isAuthAvailable()) {
      alert('Firebase не настроен. Пожалуйста, настройте Firebase для использования авторизации через Google.\n\nСм. GOOGLE_AUTH_SETUP.md');
      return;
    }

    try {
      setLoading(true);
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      
      // Получаем токен для отправки на сервер
      const token = await user.getIdToken();
      localStorage.setItem('firebaseToken', token);
      
      console.log('✅ Успешная авторизация через Google:', user.displayName);
    } catch (error) {
      console.error('❌ Ошибка авторизации:', error);
      if (error.code === 'auth/api-key-not-valid') {
        alert('Firebase API ключ не настроен. Пожалуйста, настройте Firebase.\n\nСм. GOOGLE_AUTH_SETUP.md');
      } else {
        alert('Не удалось войти через Google: ' + error.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (!isAuthAvailable()) {
      localStorage.removeItem('firebaseToken');
      setUser(null);
      if (onAuthChange) {
        onAuthChange(null);
      }
      return;
    }

    try {
      await signOut(auth);
      localStorage.removeItem('firebaseToken');
      console.log('✅ Выход выполнен');
    } catch (error) {
      console.error('❌ Ошибка выхода:', error);
      // В любом случае очищаем состояние
      localStorage.removeItem('firebaseToken');
      setUser(null);
      if (onAuthChange) {
        onAuthChange(null);
      }
    }
  };

  if (loading) {
    return (
      <div className="auth-loading">
        <div className="spinner"></div>
        <p>Загрузка...</p>
      </div>
    );
  }

  if (user) {
    return (
      <div className="auth-user">
        <div className="user-info">
          {user.photoURL && (
            <img src={user.photoURL} alt={user.displayName} className="user-avatar" />
          )}
          <div className="user-details">
            <span className="user-name">{user.displayName || user.email}</span>
            <span className="user-email">{user.email}</span>
          </div>
        </div>
        <button onClick={handleSignOut} className="btn-sign-out">
          Выйти
        </button>
      </div>
    );
  }

  if (!isAuthAvailable()) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <h2>Авторизация недоступна</h2>
          <p className="auth-subtitle">Firebase не настроен. Авторизация через Google недоступна.</p>
          <p className="auth-note">
            Для настройки авторизации см. файл GOOGLE_AUTH_SETUP.md
          </p>
          <button 
            onClick={() => {
              if (onAuthChange) {
                onAuthChange(null);
              }
            }}
            className="btn-google-signin"
            style={{ background: '#666', marginTop: '20px' }}
          >
            Продолжить без авторизации
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>Вход в систему</h2>
        <p className="auth-subtitle">Войдите через Google для доступа к платформе</p>
        <button 
          onClick={handleGoogleSignIn} 
          className="btn-google-signin"
          disabled={loading}
        >
          <svg className="google-icon" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
          </svg>
          <span>Войти через Google</span>
        </button>
        <p className="auth-note">
          Или продолжите без авторизации (с ограниченным функционалом)
        </p>
      </div>
    </div>
  );
}

export default Auth;


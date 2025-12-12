import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase/config';
import Auth from './Auth';
import './Home.css';

// Проверяем доступность Firebase Auth
const isAuthAvailable = () => {
  return auth !== null;
};

function Home() {
  const [roomId, setRoomId] = useState('');
  const [userName, setUserName] = useState('');
  const [user, setUser] = useState(null);
  const [showAuth, setShowAuth] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isAuthAvailable()) {
      // Если Firebase не настроен, разрешаем ввод имени вручную
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        // Если пользователь авторизован через Google, используем его имя
        setUserName(currentUser.displayName || currentUser.email || '');
      } else {
        // Если пользователь не авторизован, очищаем имя (можно ввести вручную)
        if (!userName) {
          setUserName('');
        }
      }
    });
    return () => unsubscribe();
  }, []);

  // Генерация ID комнаты из цифр
  const generateRoomId = () => {
    // Генерируем 6-значный номер комнаты
    return Math.floor(100000 + Math.random() * 900000).toString();
  };

  const handleCreateRoom = () => {
    const nameToUse = userName.trim() || (user ? (user.displayName || user.email) : '');
    if (!nameToUse) {
      alert('Пожалуйста, введите ваше имя');
      return;
    }
    const newRoomId = generateRoomId();
    const userId = user ? user.uid : `user-${Date.now()}`;
    navigate(`/room/${newRoomId}`, { state: { userName: nameToUse, isHost: true, userId } });
  };

  const handleJoinRoom = () => {
    const nameToUse = userName.trim() || (user ? (user.displayName || user.email) : '');
    if (!nameToUse) {
      alert('Пожалуйста, введите ваше имя');
      return;
    }
    if (!roomId.trim()) {
      alert('Пожалуйста, введите ID комнаты');
      return;
    }

    // Присоединяемся к комнате (комната создастся автоматически на сервере, если её нет)
    const userId = user ? user.uid : `user-${Date.now()}`;
    navigate(`/room/${roomId.trim()}`, { state: { userName: nameToUse, isHost: false, userId } });
  };

  if (showAuth) {
    return <Auth onAuthChange={(user) => {
      setUser(user);
      if (user) {
        setShowAuth(false);
      }
    }} />;
  }

  return (
    <div className="home-container">
      <div className="home-card">
        <h1>Онлайн-мероприятия</h1>
        <p className="subtitle">Платформа для видеоконференций, чата и голосования</p>
        
        {user && (
          <div className="user-badge">
            <span>Вошли как: {user.displayName || user.email}</span>
            <button onClick={() => setShowAuth(true)} className="btn-change-auth">
              Изменить
            </button>
          </div>
        )}
        
        {!user && isAuthAvailable() && (
          <div className="auth-prompt">
            <button onClick={() => setShowAuth(true)} className="btn-auth">
              Войти через Google
            </button>
            <p className="auth-optional">Или продолжите без авторизации</p>
          </div>
        )}
        
        {!isAuthAvailable() && (
          <div className="auth-prompt">
            <p className="auth-optional" style={{ color: '#b0b0b0', fontSize: '14px', marginBottom: '10px' }}>
              Firebase не настроен. Введите имя вручную.
            </p>
          </div>
        )}
        
        <div className="input-group">
          <label htmlFor="userName">Ваше имя:</label>
          <input
            id="userName"
            type="text"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
            placeholder={user ? (user.displayName || user.email) : "Введите ваше имя"}
            maxLength={50}
            disabled={!!user && user.displayName} // Блокируем только если есть реальное имя от Google
          />
        </div>

        <div className="actions">
          <div className="action-section">
            <h2>Создать мероприятие</h2>
            <button onClick={handleCreateRoom} className="btn btn-primary">
              Создать комнату
            </button>
          </div>

          <div className="divider">или</div>

          <div className="action-section">
            <h2>Присоединиться</h2>
            <div className="input-group">
              <input
                type="text"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                placeholder="ID комнаты"
                onKeyPress={(e) => e.key === 'Enter' && handleJoinRoom()}
              />
            </div>
            <button onClick={handleJoinRoom} className="btn btn-secondary">
              Присоединиться
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Home;


import { io } from 'socket.io-client';

const resolveServerUrl = () => {
  const envUrl = process.env.REACT_APP_SERVER_URL;

  if (typeof window !== 'undefined') {
    const defaultUrl = `${window.location.protocol}//${window.location.hostname}:5000`;

    if (!envUrl) return defaultUrl;

    const isEnvLocalhost = envUrl.includes('localhost') || envUrl.includes('127.0.0.1');
    const isHostLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

    // Если фронт открыт по IP/домену, а переменная окружения ссылается на localhost,
    // игнорируем env и используем hostname страницы (актуально для телефона)
    if (isEnvLocalhost && !isHostLocalhost) {
      return defaultUrl;
    }

    return envUrl;
  }

  return envUrl || 'http://localhost:5000';
};

const SERVER_URL = resolveServerUrl();

let socket = null;

// Получаем токен из localStorage для авторизации
const getAuthToken = () => {
  return localStorage.getItem('firebaseToken');
};

export const getSocket = () => {
  if (!socket) {
    console.log('Инициализация Socket.io подключения к:', SERVER_URL);
    const isMobile = typeof navigator !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    
    socket = io(SERVER_URL, {
      // На мобильных оставляем только long-polling для надежности
      transports: isMobile ? ['polling'] : ['polling', 'websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: Infinity,
      timeout: 20000,
      autoConnect: true,
      auth: (cb) => {
        const token = getAuthToken();
        cb({ token });
      }
    });

    // Обработка событий подключения
    socket.on('connect', () => {
      console.log('✅ Socket.io подключен:', socket.id);
      // Обновляем токен при подключении
      const token = getAuthToken();
      if (token) {
        socket.auth = { token };
      }
    });

    socket.on('disconnect', (reason) => {
      console.log('❌ Socket.io отключен:', reason);
    });

    socket.on('connect_error', (error) => {
      console.error('❌ Ошибка подключения Socket.io:', error.message);
      console.log('Проверьте, что сервер запущен на', SERVER_URL);
    });

    socket.on('reconnect', (attemptNumber) => {
      console.log('🔄 Socket.io переподключен после', attemptNumber, 'попыток');
    });

    socket.on('reconnect_attempt', (attemptNumber) => {
      console.log('🔄 Попытка переподключения #', attemptNumber);
    });

    socket.on('reconnect_error', (error) => {
      console.error('❌ Ошибка переподключения:', error.message);
    });

    socket.on('reconnect_failed', () => {
      console.error('❌ Не удалось переподключиться. Проверьте сервер.');
    });
  }
  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
    console.log('Socket.io отключен вручную');
  }
};


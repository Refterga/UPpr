const admin = require('firebase-admin');

// Инициализация Firebase Admin (если еще не инициализирован)
let firebaseAdminInitialized = false;

const initializeFirebaseAdmin = () => {
  if (firebaseAdminInitialized) return;
  
  try {
    // Проверяем, есть ли переменные окружения для Firebase
    if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_PRIVATE_KEY) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
        })
      });
      firebaseAdminInitialized = true;
      console.log('✅ Firebase Admin инициализирован');
    } else {
      console.log('⚠️ Firebase Admin не настроен (переменные окружения отсутствуют)');
    }
  } catch (error) {
    console.warn('⚠️ Ошибка инициализации Firebase Admin:', error.message);
  }
};

// Middleware для верификации Firebase токена
const verifyToken = async (req, res, next) => {
  // Если Firebase Admin не настроен, пропускаем проверку
  if (!firebaseAdminInitialized) {
    req.user = null; // Пользователь не авторизован, но доступ разрешен
    return next();
  }
  
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    req.user = null;
    return next(); // Разрешаем доступ без авторизации (для обратной совместимости)
  }
  
  const token = authHeader.split('Bearer ')[1];
  
  try {
    const decodedToken = await admin.auth().verifyIdToken(token);
    req.user = {
      uid: decodedToken.uid,
      email: decodedToken.email,
      name: decodedToken.name,
      picture: decodedToken.picture
    };
    next();
  } catch (error) {
    console.warn('⚠️ Ошибка верификации токена:', error.message);
    req.user = null;
    next(); // Разрешаем доступ даже при ошибке (для обратной совместимости)
  }
};

// Middleware для обязательной авторизации
const requireAuth = (req, res, next) => {
  if (!firebaseAdminInitialized) {
    return res.status(503).json({ 
      error: 'Авторизация не настроена на сервере' 
    });
  }
  
  if (!req.user) {
    return res.status(401).json({ 
      error: 'Требуется авторизация' 
    });
  }
  
  next();
};

// Инициализируем при загрузке модуля
initializeFirebaseAdmin();

module.exports = {
  verifyToken,
  requireAuth,
  initializeFirebaseAdmin
};


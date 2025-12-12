const rateLimit = require('express-rate-limit');

// Общий rate limiter для API
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 минут
  max: 100, // максимум 100 запросов с одного IP
  message: 'Слишком много запросов с этого IP, попробуйте позже',
  standardHeaders: true,
  legacyHeaders: false,
});

// Строгий rate limiter для загрузки файлов
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 минут
  max: 10, // максимум 10 загрузок
  message: 'Слишком много загрузок файлов, попробуйте позже',
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiter для сообщений в чате (Socket.io будет обрабатывать отдельно)
const chatLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 минута
  max: 30, // максимум 30 сообщений в минуту
  message: 'Слишком много сообщений, подождите немного',
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiter для создания комнат
const roomCreationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 час
  max: 10, // максимум 10 комнат в час
  message: 'Слишком много созданных комнат, попробуйте позже',
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = {
  apiLimiter,
  uploadLimiter,
  chatLimiter,
  roomCreationLimiter
};


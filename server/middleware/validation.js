const { body, param, validationResult } = require('express-validator');

// Middleware для обработки ошибок валидации
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Ошибка валидации',
      details: errors.array()
    });
  }
  next();
};

// Валидация для создания/присоединения к комнате
const validateRoomId = [
  param('roomId')
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('ID комнаты должен быть от 1 до 50 символов')
    .matches(/^[0-9]+$/)
    .withMessage('ID комнаты должен содержать только цифры'),
  handleValidationErrors
];

// Валидация для сообщений
const validateMessage = [
  body('message')
    .trim()
    .isLength({ min: 1, max: 1000 })
    .withMessage('Сообщение должно быть от 1 до 1000 символов')
    .escape(), // Защита от XSS
  body('userName')
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Имя пользователя должно быть от 1 до 50 символов')
    .escape(),
  body('roomId')
    .trim()
    .isLength({ min: 1, max: 50 })
    .matches(/^[0-9]+$/)
    .withMessage('ID комнаты должен содержать только цифры'),
  handleValidationErrors
];

// Валидация для голосований
const validateVote = [
  body('question')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Вопрос должен быть от 1 до 200 символов')
    .escape(),
  body('options')
    .isArray({ min: 2, max: 10 })
    .withMessage('Должно быть от 2 до 10 вариантов ответа'),
  body('options.*')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Каждый вариант ответа должен быть от 1 до 100 символов')
    .escape(),
  body('roomId')
    .trim()
    .isLength({ min: 1, max: 50 })
    .matches(/^[0-9]+$/)
    .withMessage('ID комнаты должен содержать только цифры'),
  handleValidationErrors
];

// Валидация для отправки голоса
const validateVoteSubmit = [
  body('voteId')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('ID голосования неверен'),
  body('optionIndex')
    .isInt({ min: 0 })
    .withMessage('Индекс варианта должен быть неотрицательным числом'),
  body('roomId')
    .trim()
    .isLength({ min: 1, max: 50 })
    .matches(/^[0-9]+$/)
    .withMessage('ID комнаты должен содержать только цифры'),
  handleValidationErrors
];

// Валидация для загрузки файлов
const validateFileUpload = [
  body('roomId')
    .trim()
    .isLength({ min: 1, max: 50 })
    .matches(/^[0-9]+$/)
    .withMessage('ID комнаты должен содержать только цифры'),
  body('userName')
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Имя пользователя должно быть от 1 до 50 символов')
    .escape(),
  handleValidationErrors
];

// Валидация для удаления файла
const validateFileDelete = [
  param('fileId')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('ID файла неверен'),
  handleValidationErrors
];

module.exports = {
  validateRoomId,
  validateMessage,
  validateVote,
  validateVoteSubmit,
  validateFileUpload,
  validateFileDelete,
  handleValidationErrors
};


const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const os = require('os');
const helmet = require('helmet');
const upload = require('./multer-config');
const db = require('./database');
const logger = require('./utils/logger');
const { verifyToken } = require('./middleware/auth');
const {
  validateRoomId,
  validateMessage,
  validateVote,
  validateVoteSubmit,
  validateFileUpload,
  validateFileDelete
} = require('./middleware/validation');
const {
  apiLimiter,
  uploadLimiter,
  chatLimiter,
  roomCreationLimiter
} = require('./middleware/rateLimit');
require('dotenv').config();

// Получаем локальный IP адрес для отображения
const getLocalIP = () => {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
};

const app = express();
const server = http.createServer(app);

// Настройка CORS для Socket.io
// Разрешаем подключения с любого origin в локальной сети
const localIP = getLocalIP();
const allowedOrigins = process.env.CLIENT_URL 
  ? [process.env.CLIENT_URL, `http://${localIP}:3000`, 'http://localhost:3000']
  : ['http://localhost:3000', `http://${localIP}:3000`];

const io = socketIo(server, {
  cors: {
    origin: (origin, callback) => {
      // В режиме разработки разрешаем любые origin, чтобы упростить подключение с телефонов в локальной сети
      if (process.env.NODE_ENV !== 'production') {
        return callback(null, true);
      }

      // В продакшене оставляем более строгую проверку
      if (!origin || allowedOrigins.some(allowed => origin.startsWith(allowed.replace(/:\d+$/, '')))) {
        callback(null, true);
      } else if (origin.includes('192.168.') || origin.includes('10.') || origin.includes('172.')) {
        callback(null, true);
      } else {
        console.warn('Socket.io CORS blocked origin:', origin);
        callback(new Error('Not allowed by CORS'));
      }
    },
    methods: ["GET", "POST"],
    credentials: true
  }
});

io.engine.on('connection_error', (err) => {
  console.error('Socket.io connection error', {
    code: err.code,
    message: err.message,
    context: err.context
  });
});

// CORS для Express
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.some(allowed => origin.startsWith(allowed.replace(/:\d+$/, '')))) {
      callback(null, true);
    } else if (origin && (origin.includes('192.168.') || origin.includes('10.') || origin.includes('172.'))) {
      callback(null, true);
    } else {
      callback(null, true); // В разработке разрешаем все
    }
  },
  credentials: true
}));
// Безопасность
app.use(helmet({
  contentSecurityPolicy: false, // Отключаем для Socket.io
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: false // Разрешаем загрузку файлов с другого origin (порт 3000)
}));

// Важно: express.urlencoded должен быть ПЕРЕД multer, чтобы body был доступен
app.use(express.urlencoded({ extended: true }));
app.use(express.json({ limit: '10mb' })); // Ограничение размера JSON

// Rate limiting
app.use('/api/', apiLimiter);

// Верификация токена (опционально, для обратной совместимости)
app.use(verifyToken);

// Статические файлы для загрузок с правильной обработкой кириллицы
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  setHeaders: (res, filePath) => {
    // Устанавливаем правильные заголовки для скачивания
    const fileName = path.basename(filePath);
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
  }
}));

// Хранилище активных подключений (только для Socket.io, данные в БД)
const rooms = new Map(); // Только для активных участников
const users = new Map(); // Только для активных подключений

// REST API для получения информации о комнатах
app.get('/api/rooms', (req, res) => {
  // Возвращаем только активные комнаты (с подключенными участниками)
  res.json(Array.from(rooms.keys()));
});

app.get('/api/rooms/:roomId', validateRoomId, (req, res) => {
  const roomId = req.params.roomId;
  
  // Проверяем в БД
  const room = db.getRoom(roomId);
  const activeRoom = rooms.get(roomId);
  
  if (room || activeRoom) {
    res.json({
      id: roomId,
      participants: activeRoom ? Array.from(activeRoom.participants) : [],
      createdAt: room ? new Date(room.created_at).toISOString() : new Date().toISOString(),
      exists: true
    });
  } else {
    res.status(404).json({ error: 'Room not found', exists: false });
  }
});

// API для загрузки файлов
// Важно: multer должен обрабатывать multipart/form-data ПЕРЕД валидацией
// Валидация применяется после multer, так как req.body доступен только после парсинга multipart
app.post('/api/upload', uploadLimiter, upload.single('file'), (req, res) => {
  try {
    console.log('📤 Запрос на загрузку файла');
    console.log('📤 req.body:', req.body);
    console.log('📤 req.file:', req.file ? {
      originalname: req.file.originalname,
      filename: req.file.filename,
      path: req.file.path
    } : 'null');
    
    if (!req.file) {
      return res.status(400).json({ error: 'Файл не загружен' });
    }

    const { roomId, userName } = req.body;
    
    // Валидация после multer (когда req.body уже доступен)
    if (!roomId || typeof roomId !== 'string' || !/^[0-9]+$/.test(roomId.trim())) {
      // Удаляем загруженный файл
      if (fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({ 
        error: 'Ошибка валидации',
        details: [{ msg: 'ID комнаты должен содержать только цифры' }]
      });
    }
    
    if (!userName || typeof userName !== 'string' || userName.trim().length === 0 || userName.trim().length > 50) {
      // Удаляем загруженный файл
      if (fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({ 
        error: 'Ошибка валидации',
        details: [{ msg: 'Имя пользователя должно быть от 1 до 50 символов' }]
      });
    }
    
    if (!roomId || !userName) {
      // Удаляем загруженный файл, если нет необходимых данных
      if (fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({ error: 'Не указаны roomId или userName', body: req.body });
    }

    if (process.env.NODE_ENV !== 'production') {
      console.log('📤 Данные загрузки:', {
      originalName: req.file.originalname,
      savedName: req.file.filename,
      roomId: roomId,
      userName: userName,
      path: req.file.path,
      bodyKeys: Object.keys(req.body)
    });
    }

    // Кодируем roomId для URL (на случай кириллицы)
    const encodedRoomId = encodeURIComponent(roomId);
    const encodedFileName = encodeURIComponent(req.file.filename);
    
    const fileId = `file-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const uploadedAt = Date.now();
    
    // Правильно декодируем имя файла из разных кодировок
    let originalFileName = req.file.originalname;
    try {
      // Пробуем декодировать из разных кодировок
      if (Buffer.isEncoding('utf8')) {
        originalFileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      }
    } catch (e) {
      // Если не получилось, оставляем как есть
      originalFileName = req.file.originalname;
    }
    
    const fileInfo = {
      id: fileId,
      roomId,
      fileName: originalFileName, // Правильно декодированное имя для отображения
      fileSize: req.file.size,
      fileType: req.file.mimetype,
      // Используем закодированные пути для безопасной передачи через URL
      downloadURL: `/uploads/${encodedRoomId}/${encodedFileName}`,
      uploadedBy: userName,
      uploadedAt,
      storagePath: req.file.path,
      // Сохраняем реальное имя файла на диске (которое создал multer)
      savedFileName: req.file.filename
    };

    // Сохраняем в БД
    db.addFile(fileInfo);
    
    // Также сохраняем в памяти для быстрого доступа (опционально)
    if (!rooms.has(roomId)) {
      rooms.set(roomId, {
        participants: new Set(),
        createdAt: new Date()
      });
    }

    // Уведомляем всех участников комнаты через Socket.io
    io.to(roomId).emit('file-uploaded', fileInfo);

    logger.info('File uploaded successfully', { fileId: fileInfo.id, roomId, fileName: fileInfo.fileName });
    res.json(fileInfo);
  } catch (error) {
    logger.error('File upload error', { error: error.message, stack: error.stack });
    res.status(500).json({ error: 'Ошибка при загрузке файла' });
  }
});

// API для получения списка файлов комнаты
app.get('/api/rooms/:roomId/files', validateRoomId, (req, res) => {
  const roomId = req.params.roomId;
  
  // Получаем из БД
  const files = db.getFiles(roomId);
  res.json(files);
});

// API для удаления файла
app.delete('/api/files/:fileId', validateFileDelete, (req, res) => {
  try {
    const { fileId } = req.params;
    const { roomId } = req.query;

    if (!roomId) {
      return res.status(400).json({ error: 'Не указан roomId' });
    }

    // Получаем информацию о файле из БД
    const file = db.getFile(fileId);
    if (!file || file.roomId !== roomId) {
      return res.status(404).json({ error: 'Файл не найден' });
    }
    
    // Удаляем файл с диска
    if (file.storagePath && fs.existsSync(file.storagePath)) {
      try {
        fs.unlinkSync(file.storagePath);
      } catch (unlinkError) {
        console.warn('Не удалось удалить файл с диска:', unlinkError);
      }
    }

    // Удаляем из БД
    db.deleteFile(fileId);

    // Уведомляем участников
    io.to(roomId).emit('file-deleted', { fileId });

    res.json({ success: true });
  } catch (error) {
    console.error('Ошибка удаления файла:', error);
    res.status(500).json({ error: 'Ошибка при удалении файла' });
  }
});

// API endpoint для скачивания файла (с правильной обработкой путей)
app.get('/uploads/:roomId/:fileName', (req, res) => {
  try {
    const roomId = decodeURIComponent(req.params.roomId);
    const fileName = decodeURIComponent(req.params.fileName);
    
    // НЕ очищаем roomId от кириллицы - используем как есть (как при сохранении)
    // Только убираем опасные символы для файловой системы
    const safeRoomId = roomId.replace(/[<>:"|?*\x00-\x1f]/g, '_');
    
    const filePath = path.join(__dirname, 'uploads', safeRoomId, fileName);

    console.log('📥 Запрос на скачивание:', {
      originalRoomId: roomId,
      safeRoomId: safeRoomId,
      fileName: fileName,
      filePath: filePath,
      exists: fs.existsSync(filePath)
    });

    // Проверяем существование файла
    if (!fs.existsSync(filePath)) {
      // Пробуем найти файл в папке default (для старых файлов)
      const defaultPath = path.join(__dirname, 'uploads', 'default', fileName);
      if (fs.existsSync(defaultPath)) {
        console.log('✅ Файл найден в папке default, используем его');
        const room = rooms.get(roomId);
        let originalFileName = fileName;
        if (room && room.files) {
          const fileInfo = room.files.find(f => f.savedFileName === fileName || path.basename(f.storagePath) === fileName);
          if (fileInfo) {
            originalFileName = fileInfo.fileName;
          }
        }
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(originalFileName)}"`);
        res.setHeader('Content-Type', 'application/octet-stream');
        return res.sendFile(defaultPath);
      }
      
      // Пробуем найти файл во всех папках
      const uploadsBaseDir = path.join(__dirname, 'uploads');
      if (fs.existsSync(uploadsBaseDir)) {
        const allDirs = fs.readdirSync(uploadsBaseDir, { withFileTypes: true })
          .filter(dirent => dirent.isDirectory())
          .map(dirent => dirent.name);
        
        console.error(`❌ Файл не найден в ${safeRoomId}`);
        console.error(`Доступные папки:`, allDirs);
        
        // Пробуем найти файл в любой папке
        for (const dir of allDirs) {
          const testPath = path.join(uploadsBaseDir, dir, fileName);
          if (fs.existsSync(testPath)) {
            console.log(`✅ Файл найден в папке ${dir}, используем его`);
            const room = rooms.get(roomId);
            let originalFileName = fileName;
            if (room && room.files) {
              const fileInfo = room.files.find(f => f.savedFileName === fileName || path.basename(f.storagePath) === fileName);
              if (fileInfo) {
                originalFileName = fileInfo.fileName;
              }
            }
            res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(originalFileName)}"`);
            res.setHeader('Content-Type', 'application/octet-stream');
            return res.sendFile(testPath);
          }
        }
      }
      
      console.error(`❌ Файл не найден: ${filePath}`);
      console.error(`Искали: roomId=${roomId} (safe: ${safeRoomId}), fileName=${fileName}`);
      
      return res.status(404).json({ error: 'Файл не найден', path: filePath, safeRoomId, fileName });
    }

    // Находим информацию о файле для получения оригинального имени
    const room = rooms.get(roomId);
    let originalFileName = fileName;
    if (room && room.files) {
      const fileInfo = room.files.find(f => f.savedFileName === fileName || path.basename(f.storagePath) === fileName);
      if (fileInfo) {
        originalFileName = fileInfo.fileName;
      }
    }

    // Отправляем файл с правильными заголовками
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(originalFileName)}"`);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.sendFile(filePath);
  } catch (error) {
    console.error('Ошибка отправки файла:', error);
    res.status(500).json({ error: 'Ошибка при отправке файла' });
  }
});

// Socket.io подключения для WebRTC сигналинга
io.on('connection', (socket) => {
  logger.info('User connected', { socketId: socket.id });

  // Присоединение к комнате
  socket.on('join-room', ({ roomId, userId, userName }) => {
    // Валидация roomId
    if (!roomId || !/^[0-9]+$/.test(roomId)) {
      socket.emit('error', { message: 'Неверный ID комнаты' });
      return;
    }
    
    socket.join(roomId);
    
    // Создаем комнату в БД если её нет
    if (!db.roomExists(roomId)) {
      db.createRoom(roomId, userId || socket.id, userName);
    }
    
    // Инициализация комнаты в памяти для активных подключений
    if (!rooms.has(roomId)) {
      rooms.set(roomId, {
        participants: new Set(),
        createdAt: new Date()
      });
    }
    
    const room = rooms.get(roomId);
    room.participants.add(socket.id);
    users.set(socket.id, { userId: userId || socket.id, userName, roomId });
    
    // Уведомляем других участников о новом пользователе
    socket.to(roomId).emit('user-joined', { socketId: socket.id, userId: userId || socket.id, userName });
    
    // Отправляем список текущих участников новому пользователю
    const participants = Array.from(room.participants)
      .filter(id => id !== socket.id)
      .map(id => ({
        socketId: id,
        ...users.get(id)
      }));
    
    socket.emit('room-participants', participants);

    // Также отправляем список участников для создания peer соединений
    socket.emit('participants-list', participants);
    
    logger.info('User joined room', { socketId: socket.id, userName, roomId });
  });

  // WebRTC сигналинг - передача offer
  socket.on('offer', ({ offer, targetSocketId, roomId }) => {
    socket.to(targetSocketId).emit('offer', {
      offer,
      senderSocketId: socket.id
    });
  });

  // WebRTC сигналинг - передача answer
  socket.on('answer', ({ answer, targetSocketId }) => {
    socket.to(targetSocketId).emit('answer', {
      answer,
      senderSocketId: socket.id
    });
  });

  // WebRTC сигналинг - передача ICE кандидатов
  socket.on('ice-candidate', ({ candidate, targetSocketId }) => {
    socket.to(targetSocketId).emit('ice-candidate', {
      candidate,
      senderSocketId: socket.id
    });
  });

  // Сообщения в чате
  socket.on('chat-message', ({ roomId, message, userName }) => {
    // Валидация
    if (!roomId || !/^[0-9]+$/.test(roomId)) {
      socket.emit('error', { message: 'Неверный ID комнаты' });
      return;
    }
    
    if (!message || typeof message !== 'string' || message.trim().length === 0 || message.length > 1000) {
      socket.emit('error', { message: 'Неверное сообщение' });
      return;
    }
    
    if (!userName || typeof userName !== 'string' || userName.trim().length === 0 || userName.length > 50) {
      socket.emit('error', { message: 'Неверное имя пользователя' });
      return;
    }
    
    const userId = users.get(socket.id)?.userId || socket.id;
    
    // Сохраняем в БД
    const messageData = db.addMessage(roomId, userId, userName, message.trim());
    if (messageData && messageData.id) {
      logger.info('Chat message sent', { roomId, userId, userName, messageId: messageData.id });
    }

    io.to(roomId).emit('chat-message', messageData);
  });

  // Редактирование сообщения
  socket.on('chat-message-edit', ({ messageId, newMessage, roomId }) => {
    // Валидация
    if (!roomId || !/^[0-9]+$/.test(roomId)) {
      socket.emit('error', { message: 'Неверный ID комнаты' });
      return;
    }
    
    if (!messageId || typeof messageId !== 'number') {
      socket.emit('error', { message: 'Неверный ID сообщения' });
      return;
    }
    
    if (!newMessage || typeof newMessage !== 'string' || newMessage.trim().length === 0 || newMessage.length > 1000) {
      socket.emit('error', { message: 'Неверное сообщение' });
      return;
    }
    
    const userId = users.get(socket.id)?.userId || socket.id;
    
    // Обновляем сообщение в БД
    const updatedMessage = db.updateMessage(messageId, userId, newMessage.trim());
    
    if (!updatedMessage) {
      socket.emit('error', { message: 'Не удалось отредактировать сообщение (возможно, вы не автор)' });
      return;
    }
    
    logger.info('Chat message edited', { roomId, messageId, userId });
    io.to(roomId).emit('chat-message-updated', updatedMessage);
  });

  // Запрос истории сообщений
  socket.on('chat-history-request', ({ roomId }) => {
    if (!roomId || !/^[0-9]+$/.test(roomId)) {
      socket.emit('chat-history', []);
      return;
    }
    
    // Получаем из БД
    const messages = db.getMessages(roomId);
    socket.emit('chat-history', messages);
  });

  // Запрос списка участников для создания peer соединений
  socket.on('get-participants', ({ roomId }) => {
    const room = rooms.get(roomId);
    if (room) {
      const participants = Array.from(room.participants)
        .filter(id => id !== socket.id)
        .map(id => ({
          socketId: id,
          ...users.get(id)
        }));
      socket.emit('participants-list', participants);
    }
  });

  // Запрос существующих голосований при подключении
  socket.on('votes-request', ({ roomId }) => {
    if (!roomId || !/^[0-9]+$/.test(roomId)) {
      socket.emit('votes-list', []);
      return;
    }
    
    // Получаем из БД
    const votes = db.getVotes(roomId);
    socket.emit('votes-list', votes);
  });

  // Голосование
  socket.on('vote-create', ({ roomId, question, options }) => {
    // Валидация
    if (!roomId || !/^[0-9]+$/.test(roomId)) {
      socket.emit('error', { message: 'Неверный ID комнаты' });
      return;
    }
    
    if (!question || typeof question !== 'string' || question.trim().length === 0 || question.length > 200) {
      socket.emit('error', { message: 'Неверный вопрос' });
      return;
    }
    
    if (!Array.isArray(options) || options.length < 2 || options.length > 10) {
      socket.emit('error', { message: 'Должно быть от 2 до 10 вариантов ответа' });
      return;
    }
    
    const userId = users.get(socket.id)?.userId || socket.id;
    const voteId = `vote-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    // Сохраняем в БД
    const vote = db.createVote(voteId, roomId, question.trim(), userId, options.map(opt => String(opt).trim()));
    
    io.to(roomId).emit('vote-created', vote);
  });

  socket.on('vote-submit', ({ roomId, voteId, optionIndex }) => {
    // Валидация
    if (!roomId || !/^[0-9]+$/.test(roomId)) {
      socket.emit('error', { message: 'Неверный ID комнаты' });
      return;
    }
    
    if (!voteId || typeof voteId !== 'string') {
      socket.emit('error', { message: 'Неверный ID голосования' });
      return;
    }
    
    if (typeof optionIndex !== 'number' || optionIndex < 0) {
      socket.emit('error', { message: 'Неверный индекс варианта' });
      return;
    }
    
    const userId = users.get(socket.id)?.userId || socket.id;
    
    // Отправляем голос в БД
    const updatedVote = db.submitVote(voteId, userId, optionIndex);
    
    if (!updatedVote) {
      socket.emit('error', { message: 'Не удалось отправить голос (возможно, вы уже голосовали)' });
      return;
    }
    
    io.to(roomId).emit('vote-updated', updatedVote);
  });

  socket.on('vote-delete', ({ roomId, voteId }) => {
    try {
      if (!roomId || !/^[0-9]+$/.test(roomId) || !voteId) {
        socket.emit('error', { message: 'Неверные данные для удаления голосования' });
        return;
      }

      // Пока без строгой проверки прав на сервере, опираемся на клиентский isHost
      db.deleteVote(voteId);
      io.to(roomId).emit('vote-deleted', { voteId });
    } catch (error) {
      console.error('Ошибка удаления голосования:', error);
      socket.emit('error', { message: 'Ошибка при удалении голосования' });
    }
  });

  // Отключение пользователя
  socket.on('disconnect', () => {
    const user = users.get(socket.id);
    if (user) {
      const room = rooms.get(user.roomId);
      if (room) {
        room.participants.delete(socket.id);
        socket.to(user.roomId).emit('user-left', { socketId: socket.id });
        
        // Удаляем комнату если она пустая
        if (room.participants.size === 0) {
          rooms.delete(user.roomId);
        }
      }
      users.delete(socket.id);
    }
    logger.info('User disconnected', { socketId: socket.id });
  });
});

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '0.0.0.0'; // Слушаем на всех интерфейсах

server.listen(PORT, HOST, () => {
  console.log(`\n✅ Сервер запущен на порту ${PORT}`);
  console.log(`📡 Socket.io готов к подключениям`);
  console.log(`🌐 Локальный доступ: http://localhost:${PORT}`);
  console.log(`🌐 Доступ в сети: http://${localIP}:${PORT}`);
  console.log(`🌐 Клиент должен быть на: ${process.env.CLIENT_URL || 'http://localhost:3000'}\n`);
  console.log(`💡 Для доступа из сети используйте: http://${localIP}:3000\n`);
});

// Обработка ошибок при запуске
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Ошибка: Порт ${PORT} уже занят!`);
    console.log(`💡 Решения:`);
    console.log(`   1. Остановите процесс на порту ${PORT}`);
    console.log(`   2. Используйте другой порт: PORT=5001 npm run dev\n`);
  } else {
    console.error('Ошибка сервера:', err);
  }
  process.exit(1);
});


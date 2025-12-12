const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Создаем папку для загрузок, если её нет
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Настройка multer для хранения файлов
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Получаем roomId из body (передается через FormData)
    let roomId = req.body?.roomId || req.body?.roomId;
    
    console.log('📦 Multer - req.body:', req.body);
    console.log('📦 Multer - roomId из body:', roomId);
    
    // Если roomId не передан или пустой, используем default
    if (!roomId || (typeof roomId === 'string' && roomId.trim() === '')) {
      roomId = 'default';
      console.warn('⚠️ roomId не передан, используем папку default');
    } else {
      roomId = String(roomId);
    }
    
    // НЕ очищаем roomId от кириллицы - сохраняем как есть
    // Только убираем действительно опасные символы для файловой системы Windows
    const safeRoomId = roomId.replace(/[<>:"|?*\x00-\x1f]/g, '_');
    
    const roomDir = path.join(uploadsDir, safeRoomId);
    
    // Создаем папку для комнаты, если её нет
    if (!fs.existsSync(roomDir)) {
      fs.mkdirSync(roomDir, { recursive: true });
      console.log(`✅ Создана папка для комнаты: ${roomDir}`);
    }
    
    console.log(`📁 Сохранение файла "${file.originalname}" в: ${roomDir} (roomId: ${roomId} -> ${safeRoomId})`);
    cb(null, roomDir);
  },
  filename: (req, file, cb) => {
    // Генерируем уникальное имя файла: timestamp_random_originalname
    // Сохраняем оригинальное имя файла для отображения (будет в БД)
    const uniqueSuffix = Date.now() + '_' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    // Сохраняем оригинальное имя как есть (для БД), но для файловой системы используем безопасное имя
    const safeName = Buffer.from(file.originalname, 'latin1').toString('utf8')
      .replace(/[<>:"|?*\x00-\x1f]/g, '_')
      .substring(0, 200); // Ограничиваем длину
    cb(null, `${uniqueSuffix}_${safeName}${ext}`);
  }
});

// Фильтр файлов (макс 10MB)
const fileFilter = (req, file, cb) => {
  const maxSize = 10 * 1024 * 1024; // 10MB
  
  // Проверяем размер файла (будет проверен позже)
  cb(null, true);
};

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
  fileFilter: fileFilter
});

module.exports = upload;


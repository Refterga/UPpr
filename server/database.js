const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Путь к файлу БД
const dbPath = path.join(__dirname, 'database.sqlite');

// Создаем директорию если нужно
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Подключаемся к БД
const db = new Database(dbPath);

// Включаем foreign keys
db.pragma('foreign_keys = ON');

// Создаем таблицы
db.exec(`
  -- Таблица комнат
  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL,
    host_id TEXT,
    host_name TEXT
  );

  -- Таблица сообщений
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    user_name TEXT NOT NULL,
    message TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    edited INTEGER DEFAULT 0,
    edited_at INTEGER,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
  );

  -- Индекс для быстрого поиска сообщений по комнате
  CREATE INDEX IF NOT EXISTS idx_messages_room_id ON messages(room_id);
  CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp);

  -- Таблица голосований
  CREATE TABLE IF NOT EXISTS votes (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    question TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    created_by TEXT,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
  );

  -- Таблица вариантов ответов
  CREATE TABLE IF NOT EXISTS vote_options (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vote_id TEXT NOT NULL,
    option_text TEXT NOT NULL,
    votes_count INTEGER DEFAULT 0,
    FOREIGN KEY (vote_id) REFERENCES votes(id) ON DELETE CASCADE
  );

  -- Таблица голосов пользователей (чтобы не голосовать дважды)
  CREATE TABLE IF NOT EXISTS user_votes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vote_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    option_id INTEGER NOT NULL,
    FOREIGN KEY (vote_id) REFERENCES votes(id) ON DELETE CASCADE,
    FOREIGN KEY (option_id) REFERENCES vote_options(id) ON DELETE CASCADE,
    UNIQUE(vote_id, user_id)
  );

  -- Таблица файлов
  CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    file_name TEXT NOT NULL,
    saved_file_name TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_type TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    uploaded_by TEXT NOT NULL,
    uploaded_at INTEGER NOT NULL,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
  );

  -- Индекс для быстрого поиска файлов по комнате
  CREATE INDEX IF NOT EXISTS idx_files_room_id ON files(room_id);
`);

// Миграция: добавляем колонки edited и edited_at если их нет
// SQLite не поддерживает ALTER TABLE ADD COLUMN IF NOT EXISTS, поэтому используем try-catch
try {
  db.prepare('ALTER TABLE messages ADD COLUMN edited INTEGER DEFAULT 0').run();
  console.log('✅ Добавлена колонка edited в messages');
} catch (e) {
  // Колонка уже существует, игнорируем
}

try {
  db.prepare('ALTER TABLE messages ADD COLUMN edited_at INTEGER').run();
  console.log('✅ Добавлена колонка edited_at в messages');
} catch (e) {
  // Колонка уже существует, игнорируем
}

// Подготовленные запросы для оптимизации
const stmts = {
  // Комнаты
  createRoom: db.prepare(`
    INSERT INTO rooms (id, created_at, host_id, host_name)
    VALUES (?, ?, ?, ?)
  `),
  
  getRoom: db.prepare(`
    SELECT * FROM rooms WHERE id = ?
  `),
  
  roomExists: db.prepare(`
    SELECT 1 FROM rooms WHERE id = ? LIMIT 1
  `),
  
  deleteRoom: db.prepare(`
    DELETE FROM rooms WHERE id = ?
  `),
  
  // Сообщения
  addMessage: db.prepare(`
    INSERT INTO messages (room_id, user_id, user_name, message, timestamp)
    VALUES (?, ?, ?, ?, ?)
  `),
  
  getMessages: db.prepare(`
    SELECT * FROM messages 
    WHERE room_id = ? 
    ORDER BY timestamp DESC 
    LIMIT 100
  `),
  
  updateMessage: db.prepare(`
    UPDATE messages 
    SET message = ?, edited = 1, edited_at = ?
    WHERE id = ? AND user_id = ?
  `),
  
  getMessage: db.prepare(`
    SELECT * FROM messages WHERE id = ? LIMIT 1
  `),
  
  // Голосования
  createVote: db.prepare(`
    INSERT INTO votes (id, room_id, question, created_at, created_by)
    VALUES (?, ?, ?, ?, ?)
  `),
  
  addVoteOption: db.prepare(`
    INSERT INTO vote_options (vote_id, option_text, votes_count)
    VALUES (?, ?, 0)
  `),
  
  getVotes: db.prepare(`
    SELECT DISTINCT v.id, v.room_id, v.question, v.created_at, v.created_by
    FROM votes v
    WHERE v.room_id = ?
    ORDER BY v.created_at DESC
  `),
  getVoteById: db.prepare(`
    SELECT * FROM votes WHERE id = ? LIMIT 1
  `),
  
  getVoteOptions: db.prepare(`
    SELECT * FROM vote_options WHERE vote_id = ? ORDER BY id
  `),
  
  submitVote: db.prepare(`
    INSERT INTO user_votes (vote_id, user_id, option_id)
    VALUES (?, ?, ?)
  `),
  
  incrementVoteCount: db.prepare(`
    UPDATE vote_options SET votes_count = votes_count + 1 WHERE id = ?
  `),
  
  hasUserVoted: db.prepare(`
    SELECT 1 FROM user_votes WHERE vote_id = ? AND user_id = ? LIMIT 1
  `),

  deleteVote: db.prepare(`
    DELETE FROM votes WHERE id = ?
  `),
  
  // Файлы
  addFile: db.prepare(`
    INSERT INTO files (id, room_id, file_name, saved_file_name, file_size, file_type, storage_path, uploaded_by, uploaded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),
  
  getFiles: db.prepare(`
    SELECT * FROM files WHERE room_id = ? ORDER BY uploaded_at DESC
  `),
  
  getFile: db.prepare(`
    SELECT * FROM files WHERE id = ?
  `),
  
  deleteFile: db.prepare(`
    DELETE FROM files WHERE id = ?
  `)
};

// Функции для работы с БД
const dbFunctions = {
  // Комнаты
  createRoom: (roomId, hostId, hostName) => {
    try {
      stmts.createRoom.run(roomId, Date.now(), hostId, hostName);
      return true;
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
        // Комната уже существует
        return false;
      }
      throw error;
    }
  },
  
  getRoom: (roomId) => {
    return stmts.getRoom.get(roomId);
  },
  
  roomExists: (roomId) => {
    return stmts.roomExists.get(roomId) !== undefined;
  },
  
  deleteRoom: (roomId) => {
    stmts.deleteRoom.run(roomId);
  },
  
  // Сообщения
  addMessage: (roomId, userId, userName, message) => {
    const timestamp = Date.now();
    const info = stmts.addMessage.run(roomId, userId, userName, message, timestamp);
    return {
      id: info.lastInsertRowid,
      message,
      userName,
      userId,
      timestamp: new Date(timestamp).toISOString(),
      edited: false
    };
  },
  
  getMessages: (roomId) => {
    const messages = stmts.getMessages.all(roomId);
    return messages.map(msg => ({
      id: msg.id,
      message: msg.message,
      userName: msg.user_name,
      userId: msg.user_id,
      timestamp: new Date(msg.timestamp).toISOString(),
      edited: msg.edited === 1,
      editedAt: msg.edited_at ? new Date(msg.edited_at).toISOString() : null
    })).reverse(); // Возвращаем в хронологическом порядке
  },
  
  updateMessage: (messageId, userId, newMessage) => {
    const editedAt = Date.now();
    const result = stmts.updateMessage.run(newMessage, editedAt, messageId, userId);
    if (result.changes === 0) {
      return null; // Сообщение не найдено или пользователь не автор
    }
    const message = stmts.getMessage.get(messageId);
    if (!message) return null;
    return {
      id: message.id,
      message: message.message,
      userName: message.user_name,
      userId: message.user_id,
      timestamp: new Date(message.timestamp).toISOString(),
      edited: true,
      editedAt: new Date(message.edited_at).toISOString()
    };
  },
  
  // Голосования
  createVote: (voteId, roomId, question, createdBy, options) => {
    const transaction = db.transaction((voteId, roomId, question, createdBy, options) => {
      stmts.createVote.run(voteId, roomId, question, Date.now(), createdBy);
      options.forEach(opt => {
        stmts.addVoteOption.run(voteId, opt);
      });
    });
    
    transaction(voteId, roomId, question, createdBy, options);
    
    return {
      id: voteId,
      roomId,
      question,
      options: options.map(opt => ({ text: opt, votes: 0 })),
      createdAt: new Date().toISOString()
    };
  },
  
  getVotes: (roomId) => {
    const votes = stmts.getVotes.all(roomId);
    return votes.map(vote => {
      // Получаем варианты ответов для каждого голосования
      const options = stmts.getVoteOptions.all(vote.id);
      
      return {
        id: vote.id,
        question: vote.question,
        options: options.map(opt => ({
          id: opt.id,
          text: opt.option_text,
          votes: opt.votes_count
        })),
        roomId: vote.room_id,
        createdAt: new Date(vote.created_at).toISOString()
      };
    });
  },
  
  submitVote: (voteId, userId, optionIndex) => {
    // Проверяем, не голосовал ли уже пользователь
    if (stmts.hasUserVoted.get(voteId, userId)) {
      return false; // Уже голосовал
    }
    
    // Получаем варианты ответов
    const options = stmts.getVoteOptions.all(voteId);
    if (!options[optionIndex]) {
      return false; // Неверный индекс
    }
    
    const optionId = options[optionIndex].id;
    
    // Сохраняем голос и увеличиваем счетчик
    const transaction = db.transaction((voteId, userId, optionId) => {
      stmts.submitVote.run(voteId, userId, optionId);
      stmts.incrementVoteCount.run(optionId);
    });
    
    transaction(voteId, userId, optionId);
    
    // Возвращаем обновленное голосование
    const vote = stmts.getVoteById.get(voteId);
    if (!vote) return null;
    
    const voteOptions = stmts.getVoteOptions.all(voteId);
    return {
      id: vote.id,
      question: vote.question,
      options: voteOptions.map(opt => ({
        id: opt.id,
        text: opt.option_text,
        votes: opt.votes_count
      })),
      roomId: vote.room_id,
      createdAt: new Date(vote.created_at).toISOString()
    };
  },
  
  deleteVote: (voteId) => {
    stmts.deleteVote.run(voteId);
  },
  
  // Файлы
  addFile: (fileInfo) => {
    stmts.addFile.run(
      fileInfo.id,
      fileInfo.roomId,
      fileInfo.fileName,
      fileInfo.savedFileName,
      fileInfo.fileSize,
      fileInfo.fileType,
      fileInfo.storagePath,
      fileInfo.uploadedBy,
      fileInfo.uploadedAt
    );
  },
  
  getFiles: (roomId) => {
    const files = stmts.getFiles.all(roomId);
    return files.map(file => {
      // Правильно декодируем имя файла
      let fileName = file.file_name;
      try {
        // Если имя было сохранено в неправильной кодировке, пробуем исправить
        if (fileName && Buffer.isEncoding('utf8')) {
          const decoded = Buffer.from(fileName, 'latin1').toString('utf8');
          if (!decoded.includes('')) {
            fileName = decoded;
          }
        }
      } catch (e) {
        // Оставляем как есть
      }
      
      return {
        id: file.id,
        roomId: file.room_id,
        fileName: fileName,
        savedFileName: file.saved_file_name,
        fileSize: file.file_size,
        fileType: file.file_type,
        storagePath: file.storage_path,
        uploadedBy: file.uploaded_by,
        uploadedAt: file.uploaded_at,
        downloadURL: `/uploads/${encodeURIComponent(file.room_id)}/${encodeURIComponent(file.saved_file_name)}`
      };
    });
  },
  
  getFile: (fileId) => {
    const file = stmts.getFile.get(fileId);
    if (!file) return null;
    
    return {
      id: file.id,
      roomId: file.room_id,
      fileName: file.file_name,
      savedFileName: file.saved_file_name,
      fileSize: file.file_size,
      fileType: file.file_type,
      storagePath: file.storage_path,
      uploadedBy: file.uploaded_by,
      uploadedAt: file.uploaded_at,
      downloadURL: `/uploads/${encodeURIComponent(file.room_id)}/${encodeURIComponent(file.saved_file_name)}`
    };
  },
  
  deleteFile: (fileId) => {
    stmts.deleteFile.run(fileId);
  }
};

module.exports = dbFunctions;


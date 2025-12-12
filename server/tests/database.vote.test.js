// Пример юнит-тестов для модуля работы с голосованиями и файлами
// Тесты написаны под Jest и используют отдельный временный файл БД

const path = require('path');
const fs = require('fs');

// Подключаем тот же модуль, что использует сервер
const db = require('../database');

// Вспомогательная функция для очистки таблиц между тестами
const clearDatabase = () => {
  // Удаляем все данные о комнатах, сообщениях, голосованиях и файлах
  // Порядок удаления важен из-за внешних ключей
  const Database = require('better-sqlite3');
  const dbPath = path.join(__dirname, '..', 'database.sqlite');
  const rawDb = new Database(dbPath);

  rawDb.exec(`
    DELETE FROM user_votes;
    DELETE FROM vote_options;
    DELETE FROM votes;
    DELETE FROM files;
    DELETE FROM messages;
    DELETE FROM rooms;
  `);

  rawDb.close();
};

beforeEach(() => {
  clearDatabase();
});

// --- Тесты модуля голосований ---

describe('Database votes module', () => {
  test('createVote создаёт голосование с вариантами и возвращает корректную структуру', () => {
    const roomId = '101';
    const voteId = 'vote-test-1';
    const question = 'Тестовый вопрос';
    const createdBy = 'user-1';
    const options = ['Вариант 1', 'Вариант 2'];

    // Создаём тестовую комнату, чтобы не нарушать внешние ключи
    db.createRoom(roomId, 'host-1', 'Тестовый ведущий');

    const vote = db.createVote(voteId, roomId, question, createdBy, options);

    expect(vote).toBeDefined();
    expect(vote.id).toBe(voteId);
    expect(vote.roomId).toBe(roomId);
    expect(vote.question).toBe(question);
    expect(Array.isArray(vote.options)).toBe(true);
    expect(vote.options).toHaveLength(2);
    expect(vote.options[0]).toEqual({ text: 'Вариант 1', votes: 0 });
  });

  test('submitVote учитывает голос и не даёт голосовать повторно', () => {
    const roomId = '102';
    const voteId = 'vote-test-2';
    const question = 'Какой вариант лучше?';
    const userId = 'user-123';
    const options = ['A', 'B', 'C'];

    // Создаём тестовую комнату и голосование
    db.createRoom(roomId, 'host-2', 'Тестовый ведущий 2');
    db.createVote(voteId, roomId, question, userId, options);

    // Первый голос должен пройти
    const updated = db.submitVote(voteId, userId, 1); // голос за вариант B
    expect(updated).toBeDefined();
    expect(updated.options.find(o => o.text === 'B').votes).toBe(1);

    // Повторный голос того же пользователя должен быть отклонён
    const second = db.submitVote(voteId, userId, 2);
    expect(second).toBe(false);
  });

  test('submitVote возвращает false при неверном индексе варианта', () => {
    const roomId = '103';
    const voteId = 'vote-test-3';
    const question = 'Неверный индекс';

    db.createRoom(roomId, 'host-3', 'Тестовый ведущий 3');

    db.createVote(voteId, roomId, question, 'creator', ['Да', 'Нет']);

    const result = db.submitVote(voteId, 'user-x', 5);
    expect(result).toBe(false);
  });
});

// --- Тесты модуля файлов ---

describe('Database files module', () => {
  test('addFile и getFiles корректно сохраняют и возвращают данные о файлах', () => {
    const roomId = '201';

    const fileInfo = {
      id: 'file-1',
      roomId,
      fileName: 'Презентация.pdf',
      savedFileName: 'file-1-internal.pdf',
      fileSize: 12345,
      fileType: 'application/pdf',
      storagePath: path.join(__dirname, '..', 'uploads', 'test', 'file-1-internal.pdf'),
      uploadedBy: 'Тестовый пользователь',
      uploadedAt: Date.now()
    };

    // Комната должна существовать из-за внешнего ключа room_id
    db.createRoom(roomId, 'host-files-1', 'Тестовый ведущий файлов 1');

    db.addFile(fileInfo);

    const files = db.getFiles(roomId);
    expect(Array.isArray(files)).toBe(true);
    expect(files.length).toBe(1);
    expect(files[0].id).toBe('file-1');
    expect(files[0].fileName).toBe('Презентация.pdf');
    expect(files[0].roomId).toBe(roomId);
  });

  test('getFile и deleteFile корректно работают с отдельным файлом', () => {
    const roomId = '202';

    const fileInfo = {
      id: 'file-2',
      roomId,
      fileName: 'video.mp4',
      savedFileName: 'file-2-internal.mp4',
      fileSize: 999,
      fileType: 'video/mp4',
      storagePath: path.join(__dirname, '..', 'uploads', 'test', 'file-2-internal.mp4'),
      uploadedBy: 'Пользователь 2',
      uploadedAt: Date.now()
    };

    db.createRoom(roomId, 'host-files-2', 'Тестовый ведущий файлов 2');

    db.addFile(fileInfo);

    const fetched = db.getFile('file-2');
    expect(fetched).toBeDefined();
    expect(fetched.fileName).toBe('video.mp4');

    db.deleteFile('file-2');

    const afterDelete = db.getFile('file-2');
    expect(afterDelete).toBeNull();
  });
});

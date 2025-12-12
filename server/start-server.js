// Скрипт для проверки и запуска сервера
const http = require('http');

const PORT = process.env.PORT || 5000;

// Проверяем, свободен ли порт
const checkPort = (port) => {
  return new Promise((resolve, reject) => {
    const server = http.createServer();
    
    server.listen(port, () => {
      server.once('close', () => {
        resolve(true);
      });
      server.close();
    });
    
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`❌ Порт ${port} уже занят!`);
        console.log(`Остановите процесс на порту ${port} или используйте другой порт.`);
        reject(err);
      } else {
        reject(err);
      }
    });
  });
};

checkPort(PORT)
  .then(() => {
    console.log(`✅ Порт ${PORT} свободен`);
    console.log('Запускаем сервер...');
    require('./index.js');
  })
  .catch((err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`\n💡 Решения:`);
      console.log(`1. Остановите процесс на порту ${PORT}`);
      console.log(`2. Используйте другой порт: PORT=5001 npm run dev`);
      process.exit(1);
    } else {
      console.error('Ошибка:', err);
      process.exit(1);
    }
  });


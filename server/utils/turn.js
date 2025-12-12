// TURN сервер конфигурация для WebRTC
// Используем бесплатные публичные TURN серверы

const getTurnConfig = () => {
  // Если есть свои TURN серверы, используйте их
  if (process.env.TURN_SERVER_URL && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    return {
      iceServers: [
        {
          urls: process.env.TURN_SERVER_URL,
          username: process.env.TURN_USERNAME,
          credential: process.env.TURN_CREDENTIAL
        },
        {
          urls: 'stun:stun.l.google.com:19302'
        }
      ]
    };
  }

  // Используем бесплатные публичные STUN серверы
  // Для TURN нужен платный сервер или свой
  return {
    iceServers: [
      {
        urls: 'stun:stun.l.google.com:19302'
      },
      {
        urls: 'stun:stun1.l.google.com:19302'
      },
      {
        urls: 'stun:stun2.l.google.com:19302'
      },
      {
        urls: 'stun:stun3.l.google.com:19302'
      },
      {
        urls: 'stun:stun4.l.google.com:19302'
      }
    ]
  };
};

// Для продакшена рекомендуется использовать платные TURN серверы:
// - Twilio (https://www.twilio.com/stun-turn)
// - Metered TURN (https://www.metered.ca/tools/openrelay/)
// - Xirsys (https://xirsys.com/)

module.exports = { getTurnConfig };


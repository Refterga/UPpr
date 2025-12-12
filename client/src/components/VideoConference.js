import React, { useEffect, useRef, useState } from 'react';
import Peer from 'simple-peer';
import { VideoIcon, MicrophoneIcon } from './Icons';
import './VideoConference.css';

// TURN сервер конфигурация
const getTurnConfig = () => {
  // Используем бесплатные STUN серверы Google
  // Для продакшена рекомендуется использовать платные TURN серверы
  return {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun3.l.google.com:19302' },
      { urls: 'stun:stun4.l.google.com:19302' }
    ]
  };
};

function VideoConference({ socket, roomId, userName, isHost }) {
  const [localStream, setLocalStream] = useState(null);
  const [peers, setPeers] = useState({});
  const [isVideoEnabled, setIsVideoEnabled] = useState(false);
  const [isAudioEnabled, setIsAudioEnabled] = useState(false);
  const [isLocalExpanded, setIsLocalExpanded] = useState(false);
  const localVideoRef = useRef(null);
  const peersRef = useRef([]);
  const userVideoRefs = useRef({});

  useEffect(() => {
    // Проверяем доступность getUserMedia
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      console.warn('getUserMedia не доступен. Возможно, используется HTTP вместо HTTPS.');
      // Продолжаем работу без видео/аудио
      return;
    }

    // Запрос доступа к камере и микрофону
    navigator.mediaDevices.getUserMedia({ 
      video: { 
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: 'user'
      }, 
      audio: {
        echoCancellation: true,
        noiseSuppression: true
      }
    })
    .then(stream => {
      console.log('✅ Получен поток медиа:', stream);
      // Отключаем дорожки по умолчанию, чтобы камера и микрофон были выключены
      stream.getVideoTracks().forEach(track => (track.enabled = false));
      stream.getAudioTracks().forEach(track => (track.enabled = false));
      setLocalStream(stream);
    })
    .catch(err => {
      console.error('Error accessing media devices:', err);
      // Не показываем alert на мобильных устройствах, просто логируем
      console.warn('Не удалось получить доступ к камере/микрофону:', err.message);
      // Продолжаем работу без видео/аудио
    });

    // Обработка новых участников
    socket.on('user-joined', ({ socketId, userId, userName: peerUserName }) => {
      // Создаем peer только если локальный поток уже готов
      if (localStream) {
        createPeer(socketId, true);
      } else {
        // Если поток еще не готов, сохраняем информацию о пользователе
        // Peer будет создан когда поток станет доступен
        console.log('⏳ Поток еще не готов, отложим создание peer для', socketId);
      }
    });

    // Обработка WebRTC сигналинга
    socket.on('offer', ({ offer, senderSocketId }) => {
      handleOffer(offer, senderSocketId);
    });

    socket.on('answer', ({ answer, senderSocketId }) => {
      handleAnswer(answer, senderSocketId);
    });

    socket.on('ice-candidate', ({ candidate, senderSocketId }) => {
      handleIceCandidate(candidate, senderSocketId);
    });

    socket.on('user-left', ({ socketId }) => {
      if (peersRef.current.find(p => p.socketId === socketId)) {
        const peer = peersRef.current.find(p => p.socketId === socketId);
        if (peer && peer.peer) {
          peer.peer.destroy();
        }
        peersRef.current = peersRef.current.filter(p => p.socketId !== socketId);
        setPeers(prev => {
          const newPeers = { ...prev };
          delete newPeers[socketId];
          return newPeers;
        });
        if (userVideoRefs.current[socketId]) {
          delete userVideoRefs.current[socketId];
        }
      }
    });

    return () => {
      // Очистка при размонтировании
      if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
      }
      peersRef.current.forEach(({ peer }) => {
        if (peer) peer.destroy();
      });
    };
  }, [socket, roomId]);

  // Обновляем video элемент при изменении localStream
  useEffect(() => {
    if (localStream && localVideoRef.current) {
      const videoElement = localVideoRef.current;
      
      // Устанавливаем поток
      videoElement.srcObject = localStream;
      
      // Воспроизводим видео с обработкой ошибок
      const playPromise = videoElement.play();
      
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            console.log('✅ Видео поток установлен и воспроизводится');
          })
          .catch(err => {
            // Игнорируем AbortError - это нормально при быстрых обновлениях
            if (err.name !== 'AbortError') {
              console.warn('⚠️ Ошибка воспроизведения видео:', err.name, err.message);
            }
          });
      }
    }
  }, [localStream]);

  // Создаем peer соединения для уже подключенных пользователей когда поток готов
  useEffect(() => {
    if (localStream && socket && socket.connected) {
      // Запрашиваем список участников и создаем peer для них
      socket.emit('get-participants', { roomId });
    }
  }, [localStream, socket, roomId]);

  const createPeer = (socketId, initiator) => {
    if (!localStream) {
      console.warn('⚠️ Нет локального потока для создания peer, отложим создание');
      // Не создаем peer если потока нет - он будет создан когда поток станет доступен
      return;
    }

    // Проверяем, не создан ли уже peer для этого socketId
    if (peersRef.current.find(p => p.socketId === socketId)) {
      console.log('ℹ️ Peer для', socketId, 'уже существует');
      return;
    }

    console.log('🔗 Создаем peer соединение для', socketId, 'initiator:', initiator);
    const peer = new Peer({
      initiator,
      trickle: false,
      stream: localStream,
      config: getTurnConfig() // Добавляем TURN/STUN конфигурацию
    });

    peer.on('signal', (signal) => {
      if (initiator) {
        socket.emit('offer', { offer: signal, targetSocketId: socketId, roomId });
      } else {
        socket.emit('answer', { answer: signal, targetSocketId: socketId });
      }
    });

    peer.on('stream', (stream) => {
      if (!userVideoRefs.current[socketId]) {
        const video = document.createElement('video');
        video.srcObject = stream;
        video.autoplay = true;
        video.playsInline = true;
        userVideoRefs.current[socketId] = video;
        setPeers(prev => ({ ...prev, [socketId]: { video, stream } }));
      }
    });

    peer.on('error', (err) => {
      console.error('Peer error:', err);
    });

    peersRef.current.push({ socketId, peer });
  };

  const handleOffer = (offer, senderSocketId) => {
    createPeer(senderSocketId, false);
    const peer = peersRef.current.find(p => p.socketId === senderSocketId);
    if (peer && peer.peer) {
      peer.peer.signal(offer);
    }
  };

  const handleAnswer = (answer, senderSocketId) => {
    const peer = peersRef.current.find(p => p.socketId === senderSocketId);
    if (peer && peer.peer) {
      peer.peer.signal(answer);
    }
  };

  const handleIceCandidate = (candidate, senderSocketId) => {
    const peer = peersRef.current.find(p => p.socketId === senderSocketId);
    if (peer && peer.peer) {
      peer.peer.signal(candidate);
    }
  };

  const toggleLocalSize = () => {
    setIsLocalExpanded(prev => !prev);
  };

  const toggleVideo = () => {
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !isVideoEnabled;
        setIsVideoEnabled(!isVideoEnabled);
      }
    } else {
      // Если поток не доступен, просто переключаем состояние UI
      setIsVideoEnabled(!isVideoEnabled);
    }
  };

  const toggleAudio = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !isAudioEnabled;
        setIsAudioEnabled(!isAudioEnabled);
      }
    } else {
      // Если поток не доступен, просто переключаем состояние UI
      setIsAudioEnabled(!isAudioEnabled);
    }
  };

  const peerEntries = Object.entries(peers);

  return (
    <div className="video-conference">
      <div className="video-grid">
        <div className={`video-item local ${isLocalExpanded ? 'expanded' : ''}`}>
          <button
            type="button"
            className="video-resize-btn"
            onClick={toggleLocalSize}
            title={isLocalExpanded ? 'Уменьшить видео' : 'Увеличить видео'}
          >
            {isLocalExpanded ? '🗕' : '🗖'}
          </button>
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="video-element"
            style={{ 
              width: '100%', 
              height: '100%', 
              objectFit: 'cover',
              display: isVideoEnabled && localStream ? 'block' : 'none'
            }}
          />
          <div className="video-label">{userName} (Вы)</div>
          {(!isVideoEnabled || !localStream) && (
            <div className="video-placeholder">
              <VideoIcon enabled={false} />
              <span>{!localStream ? 'Камера недоступна' : 'Камера выключена'}</span>
            </div>
          )}
        </div>

        {peerEntries.map(([socketId, { video }]) => (
          <div key={socketId} className="video-item">
            <div
              ref={(el) => {
                if (el && video && !el.querySelector('video')) {
                  el.appendChild(video);
                }
              }}
              className="video-container"
            />
            <div className="video-label">Участник</div>
          </div>
        ))}
      </div>

      <div className="video-controls">
        <button
          onClick={toggleVideo}
          className={`control-btn ${isVideoEnabled ? 'active' : 'inactive'}`}
        >
          <VideoIcon enabled={isVideoEnabled} />
          <span className="control-btn-label">
            {isVideoEnabled ? 'Выкл камеры' : 'Вкл камеры'}
          </span>
        </button>
        <button
          onClick={toggleAudio}
          className={`control-btn ${isAudioEnabled ? 'active' : 'inactive'}`}
        >
          <MicrophoneIcon enabled={isAudioEnabled} />
          <span className="control-btn-label">
            {isAudioEnabled ? 'Выкл микрофона' : 'Вкл микрофона'}
          </span>
        </button>
      </div>
    </div>
  );
}

export default VideoConference;


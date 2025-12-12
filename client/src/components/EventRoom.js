import React, { useState, useEffect } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { getSocket } from '../utils/socket';
import VideoConference from './VideoConference';
import Chat from './Chat';
import './EventRoom.css';

function EventRoom() {
  const { roomId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const socket = getSocket();
  
  const { userName, isHost, userId } = location.state || { userName: 'Гость', isHost: false, userId: null };
  const [participants, setParticipants] = useState([]);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    // Проверяем подключение перед отправкой событий
    const handleConnect = () => {
      setIsConnected(true);
      console.log('✅ Подключено к серверу');
      // Подключаемся к комнате только после успешного подключения
      socket.emit('join-room', { 
        roomId, 
        userId: `user-${Date.now()}`, 
        userName 
      });
    };

    const handleDisconnect = (reason) => {
      setIsConnected(false);
      console.log('❌ Отключено от сервера:', reason);
    };

    const handleConnectError = (error) => {
      setIsConnected(false);
      console.error('❌ Ошибка подключения:', error);
    };

    // Если уже подключен, сразу присоединяемся к комнате
    if (socket.connected) {
      handleConnect();
    } else {
      // Ждем подключения
      socket.on('connect', handleConnect);
    }

    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);

    socket.on('room-participants', (participantsList) => {
      setParticipants(participantsList);
    });

    socket.on('user-joined', ({ socketId, userId, userName }) => {
      console.log('User joined:', userName);
      // Обновление списка участников обрабатывается в VideoConference
    });

    socket.on('user-left', ({ socketId }) => {
      console.log('User left:', socketId);
      // Обновление списка участников обрабатывается в VideoConference
    });

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('room-participants');
      socket.off('user-joined');
      socket.off('user-left');
      // Не отключаем socket полностью, так как он может использоваться другими компонентами
    };
  }, [roomId, userName, socket]);

  const handleLeaveRoom = () => {
    if (window.confirm('Вы уверены, что хотите покинуть комнату?')) {
      socket.disconnect();
      navigate('/');
    }
  };

  return (
    <div className="event-room">
      <header className="room-header">
        <div className="room-info">
          <h2>Комната: <span className="room-id">{roomId}</span></h2>
          <span className={`connection-status ${isConnected ? 'connected' : 'disconnected'}`}>
            {isConnected ? '● Подключено' : '○ Отключено'}
          </span>
        </div>
        <div className="user-info">
          <span>Вы: {userName}</span>
          {isHost && <span className="host-badge">Организатор</span>}
        </div>
        <button onClick={handleLeaveRoom} className="btn-leave">
          Покинуть комнату
        </button>
      </header>

      <div className="room-content">
        <div className="room-main">
          <div className="room-video-column">
            <VideoConference 
              socket={socket} 
              roomId={roomId} 
              userName={userName}
              isHost={isHost}
            />
          </div>
          <div className="room-chat-column">
            <Chat 
              socket={socket} 
              roomId={roomId} 
              userName={userName} 
              userId={userId || `user-${Date.now()}`}
              isHost={isHost}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default EventRoom;


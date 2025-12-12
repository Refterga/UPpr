import React, { useState, useEffect, useRef } from 'react';
import Snackbar from './Snackbar';
import { VotingIcon } from './Icons';
import './Chat.css';

const resolveServerUrl = () => {
  const envUrl = process.env.REACT_APP_SERVER_URL;

  if (typeof window !== 'undefined') {
    const defaultUrl = `${window.location.protocol}//${window.location.hostname}:5000`;

    if (!envUrl) return defaultUrl;

    const isEnvLocalhost = envUrl.includes('localhost') || envUrl.includes('127.0.0.1');
    const isHostLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

    if (isEnvLocalhost && !isHostLocalhost) {
      return defaultUrl;
    }

    return envUrl;
  }

  return envUrl || 'http://localhost:5000';
};

const SERVER_URL = resolveServerUrl();

function Chat({ socket, roomId, userName, userId, isHost }) {
  const [messages, setMessages] = useState([]);
  const [files, setFiles] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editText, setEditText] = useState('');
  const [snackbar, setSnackbar] = useState({ open: false, message: '', type: 'error' });
  const [uploading, setUploading] = useState(false);
  const [votes, setVotes] = useState([]);
  const [userVotes, setUserVotes] = useState({});
  const [showVotingPanel, setShowVotingPanel] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newVoteQuestion, setNewVoteQuestion] = useState('');
  const [newVoteOptions, setNewVoteOptions] = useState(['', '']);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    // Запрашиваем историю сообщений при подключении
    const requestHistory = () => {
      if (socket && socket.connected) {
        socket.emit('chat-history-request', { roomId });
      }
    };

    // Запрашиваем историю при подключении
    if (socket) {
      if (socket.connected) {
        requestHistory();
      } else {
        socket.once('connect', requestHistory);
      }
    }

    const handleChatMessage = (data) => {
      // Проверяем, нет ли уже такого сообщения (избегаем дублирования)
      setMessages(prev => {
        // Проверяем по ID если есть, иначе по содержимому
        if (data.id) {
          if (prev.find(msg => msg.id === data.id)) {
            return prev;
          }
        } else {
          const isDuplicate = prev.some(msg => 
            msg.message === data.message &&
            msg.userName === data.userName &&
            Math.abs(new Date(msg.timestamp).getTime() - new Date(data.timestamp).getTime()) < 1000
          );
          if (isDuplicate) {
            return prev;
          }
        }
        
        return [...prev, data];
      });
    };

    const handleChatHistory = (history) => {
      if (Array.isArray(history) && history.length > 0) {
        setMessages(history);
      }
    };

    const handleMessageUpdated = (updatedMessage) => {
      setMessages(prev => 
        prev.map(msg => msg.id === updatedMessage.id ? updatedMessage : msg)
      );
      setEditingMessageId(null);
      setEditText('');
    };

    socket.on('chat-message', handleChatMessage);
    socket.on('chat-history', handleChatHistory);
    socket.on('chat-message-updated', handleMessageUpdated);

    return () => {
      socket.off('chat-message', handleChatMessage);
      socket.off('chat-history', handleChatHistory);
      socket.off('chat-message-updated', handleMessageUpdated);
      socket.off('connect', requestHistory);
    };
  }, [socket, roomId]);

  useEffect(() => {
    let isMounted = true;

    const loadFiles = async () => {
      try {
        const response = await fetch(`${SERVER_URL}/api/rooms/${roomId}/files`);
        if (!response.ok) return;
        const filesList = await response.json();
        if (!isMounted) return;
        setFiles((filesList || []).sort((a, b) => (a.uploadedAt || 0) - (b.uploadedAt || 0)));
      } catch (error) {
        console.error('Ошибка загрузки списка файлов для чата:', error);
      }
    };

    loadFiles();

    const handleFileUploaded = (file) => {
      setFiles((prev) => {
        if (prev.find((f) => f.id === file.id)) {
          return prev;
        }
        const next = [...prev, file];
        return next.sort((a, b) => (a.uploadedAt || 0) - (b.uploadedAt || 0));
      });
    };

    const handleFileDeleted = ({ fileId }) => {
      setFiles((prev) => prev.filter((f) => f.id !== fileId));
    };

    socket.on('file-uploaded', handleFileUploaded);
    socket.on('file-deleted', handleFileDeleted);

    return () => {
      isMounted = false;
      socket.off('file-uploaded', handleFileUploaded);
      socket.off('file-deleted', handleFileDeleted);
    };
  }, [socket, roomId]);

  useEffect(() => {
    const requestVotes = () => {
      if (socket && socket.connected) {
        socket.emit('votes-request', { roomId });
      }
    };

    if (socket) {
      if (socket.connected) {
        requestVotes();
      }
      socket.on('connect', requestVotes);
    }

    const handleVotesList = (votesList) => {
      setVotes(votesList || []);
    };

    const handleVoteCreated = (vote) => {
      setVotes((prev) => {
        if (prev.find((v) => v.id === vote.id)) {
          return prev;
        }
        return [...prev, vote];
      });
    };

    const handleVoteUpdated = (updatedVote) => {
      setVotes((prev) => prev.map((v) => (v.id === updatedVote.id ? updatedVote : v)));
    };

    const handleVoteDeleted = ({ voteId }) => {
      setVotes((prev) => prev.filter((v) => v.id !== voteId));
      setUserVotes((prev) => {
        const next = { ...prev };
        delete next[voteId];
        return next;
      });
    };

    socket.on('votes-list', handleVotesList);
    socket.on('vote-created', handleVoteCreated);
    socket.on('vote-updated', handleVoteUpdated);
    socket.on('vote-deleted', handleVoteDeleted);

    return () => {
      socket.off('connect', requestVotes);
      socket.off('votes-list', handleVotesList);
      socket.off('vote-created', handleVoteCreated);
      socket.off('vote-updated', handleVoteUpdated);
      socket.off('vote-deleted', handleVoteDeleted);
    };
  }, [socket, roomId]);

  useEffect(() => {
    // Используем instant scroll на мобильных для производительности
    const isMobile = window.innerWidth <= 768;
    messagesEndRef.current?.scrollIntoView({ behavior: isMobile ? 'auto' : 'smooth' });
  }, [messages]);

  const showSnackbar = (message, type = 'error') => {
    setSnackbar({ open: true, message, type });
    setTimeout(() => setSnackbar({ open: false, message: '', type: 'error' }), 4000);
  };

  const handleOpenFileDialog = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileSelect = async (e) => {
    const selectedFile = e.target.files && e.target.files[0];
    if (!selectedFile) return;

    if (selectedFile.size > 10 * 1024 * 1024) {
      showSnackbar('Файл слишком большой. Максимальный размер: 10MB', 'error');
      e.target.value = '';
      return;
    }

    await uploadFile(selectedFile);
    e.target.value = '';
  };

  const uploadFile = async (file) => {
    if (!socket || !socket.connected) {
      showSnackbar('Нет подключения к серверу. Файл не будет загружен.', 'error');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('roomId', roomId);
      formData.append('userName', userName);

      const response = await fetch(`${SERVER_URL}/api/upload`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Ошибка загрузки файла');
      }

      await response.json();
      showSnackbar('Файл успешно загружен', 'success');
    } catch (error) {
      console.error('Ошибка загрузки файла из чата:', error);
      showSnackbar(error.message || 'Ошибка при загрузке файла', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadFile = async (file) => {
    try {
      const downloadURL = `${SERVER_URL}${file.downloadURL}`;
      const response = await fetch(downloadURL, { method: 'GET' });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Ошибка ответа сервера при скачивании файла:', response.status, errorData);
        throw new Error(`Файл не найден (${response.status})`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.fileName || 'file';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      showSnackbar('Файл успешно скачан', 'success');
    } catch (error) {
      console.error('Ошибка скачивания файла из чата:', error);
      showSnackbar(`Ошибка при скачивании файла: ${error.message}`, 'error');
    }
  };

  const handleDeleteFile = async (file) => {
    if (!window.confirm('Вы уверены, что хотите удалить этот файл?')) {
      return;
    }

    try {
      const response = await fetch(`${SERVER_URL}/api/files/${file.id}?roomId=${roomId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Ошибка удаления файла');
      }

      showSnackbar('Файл удален', 'success');
    } catch (error) {
      console.error('Ошибка удаления файла из чата:', error);
      showSnackbar('Ошибка при удалении файла', 'error');
    }
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    
    if (!socket || !socket.connected) {
      showSnackbar('Нет подключения к серверу. Проверьте соединение.', 'error');
      return;
    }

    const messageText = newMessage.trim();
    setNewMessage('');
    
    socket.emit('chat-message', {
      roomId,
      message: messageText,
      userName
    });
  };

  const handleStartEdit = (message) => {
    if (message.userId !== userId && message.userName !== userName) {
      return; // Не можем редактировать чужие сообщения
    }
    setEditingMessageId(message.id);
    setEditText(message.message);
  };

  const handleCancelEdit = () => {
    setEditingMessageId(null);
    setEditText('');
  };

  const handleSaveEdit = (messageId) => {
    if (!editText.trim()) {
      showSnackbar('Сообщение не может быть пустым', 'error');
      return;
    }

    if (!socket || !socket.connected) {
      showSnackbar('Нет подключения к серверу', 'error');
      return;
    }

    socket.emit('chat-message-edit', {
      messageId,
      newMessage: editText.trim(),
      roomId
    });
  };

  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('ru-RU', { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  const canEdit = (message) => {
    return message.userId === userId || message.userName === userName;
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    if (!bytes) return '';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  const formatFileDate = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleCreateVote = (e) => {
    e.preventDefault();
    if (!isHost) {
      showSnackbar('Только организатор может создавать голосования', 'error');
      return;
    }

    if (!newVoteQuestion.trim()) {
      showSnackbar('Введите тему голосования', 'error');
      return;
    }

    const options = newVoteOptions.map((opt) => opt.trim()).filter(Boolean);
    if (options.length < 2) {
      showSnackbar('Добавьте минимум 2 варианта ответа', 'error');
      return;
    }

    if (!socket || !socket.connected) {
      showSnackbar('Нет подключения к серверу', 'error');
      return;
    }

    socket.emit('vote-create', {
      roomId,
      question: newVoteQuestion.trim(),
      options,
    });

    setNewVoteQuestion('');
    setNewVoteOptions(['', '']);
    setShowCreateForm(false);
  };

  const handleAddVoteOption = () => {
    setNewVoteOptions((prev) => [...prev, '']);
  };

  const handleVoteOptionChange = (index, value) => {
    setNewVoteOptions((prev) => {
      const updated = [...prev];
      updated[index] = value;
      return updated;
    });
  };

  const handleVote = (voteId, optionIndex) => {
    if (userVotes[voteId] !== undefined) {
      return;
    }

    if (!socket || !socket.connected) {
      showSnackbar('Нет подключения к серверу', 'error');
      return;
    }

    socket.emit('vote-submit', {
      roomId,
      voteId,
      optionIndex,
    });

    setUserVotes((prev) => ({ ...prev, [voteId]: optionIndex }));
  };

  const getTotalVotes = (vote) => {
    if (!vote || !Array.isArray(vote.options)) return 0;
    return vote.options.reduce((sum, opt) => sum + (opt.votes || 0), 0);
  };

  const getPercentage = (votesCount, total) => {
    if (!total) return 0;
    return Math.round((votesCount / total) * 100);
  };

  const handleDeleteVote = (voteId) => {
    if (!isHost) {
      showSnackbar('Только организатор может удалять голосования', 'error');
      return;
    }

    if (!window.confirm('Удалить это голосование?')) {
      return;
    }

    if (!socket || !socket.connected) {
      showSnackbar('Нет подключения к серверу', 'error');
      return;
    }

    socket.emit('vote-delete', { roomId, voteId });
  };

  return (
    <div className="chat-container">
      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="chat-empty">
            <p>Пока нет сообщений. Начните общение!</p>
          </div>
        ) : (
          messages.map((msg, index) => {
            const isEditing = editingMessageId === msg.id;
            const isOwn = canEdit(msg);

            return (
              <div 
                key={msg.id || index} 
                className={`chat-message ${isOwn ? 'own' : ''}`}
              >
                <div className="message-header">
                  <span className="message-author">{msg.userName}</span>
                  <span className="message-time">
                    {formatTime(msg.timestamp)}
                    {msg.edited && <span className="edited-badge"> (изменено)</span>}
                  </span>
                  {isOwn && !isEditing && (
                    <button 
                      className="edit-message-btn"
                      onClick={() => handleStartEdit(msg)}
                      title="Редактировать"
                    >
                      ✏️
                    </button>
                  )}
                </div>
                {isEditing ? (
                  <div className="message-edit-form">
                    <input
                      type="text"
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="edit-input"
                      autoFocus
                      onKeyPress={(e) => {
                        if (e.key === 'Enter') {
                          handleSaveEdit(msg.id);
                        } else if (e.key === 'Escape') {
                          handleCancelEdit();
                        }
                      }}
                    />
                    <div className="edit-actions">
                      <button onClick={() => handleSaveEdit(msg.id)} className="save-edit-btn">
                        Сохранить
                      </button>
                      <button onClick={handleCancelEdit} className="cancel-edit-btn">
                        Отмена
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="message-content">{msg.message}</div>
                )}
              </div>
            );
          })
        )}

        {files.length > 0 && (
          <div className="chat-files-section">
            {files.map((file) => (
              <div
                key={file.id}
                className="chat-message file-message"
              >
                <div className="message-header">
                  <span className="message-author">{file.uploadedBy}</span>
                  <span className="message-time">
                    {formatFileDate(file.uploadedAt)}
                  </span>
                </div>
                <div className="file-message-body">
                  <div className="file-message-info">
                    <div
                      className="file-message-name"
                      title={file.fileName}
                    >
                      {decodeURIComponent(file.fileName || '')}
                    </div>
                    <div className="file-message-meta">
                      {formatFileSize(file.fileSize)}
                    </div>
                  </div>
                  <div className="file-message-actions">
                    <button
                      type="button"
                      className="file-action-btn download"
                      onClick={() => handleDownloadFile(file)}
                      title="Скачать файл"
                    >
                      ⬇️
                    </button>
                    {file.uploadedBy === userName && (
                      <button
                        type="button"
                        className="file-action-btn delete"
                        onClick={() => handleDeleteFile(file)}
                        title="Удалить файл"
                      >
                        🗑️
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {showVotingPanel && (
        <div className="chat-voting-panel">
          <div className="chat-voting-header">
            <span className="chat-voting-title">Голосования</span>
            {isHost && (
              <button
                type="button"
                className="chat-voting-toggle-create"
                onClick={() => setShowCreateForm((prev) => !prev)}
              >
                {showCreateForm ? 'Отменить' : 'Создать'}
              </button>
            )}
          </div>

          {isHost && showCreateForm && (
            <form className="chat-vote-create-form" onSubmit={handleCreateVote}>
              <input
                type="text"
                className="chat-vote-question-input"
                placeholder="Тема голосования"
                value={newVoteQuestion}
                onChange={(e) => setNewVoteQuestion(e.target.value)}
                maxLength={200}
              />
              <div className="chat-vote-options">
                {newVoteOptions.map((option, index) => (
                  <input
                    key={index}
                    type="text"
                    className="chat-vote-option-input"
                    placeholder={`Вариант ${index + 1}`}
                    value={option}
                    onChange={(e) => handleVoteOptionChange(index, e.target.value)}
                    maxLength={100}
                  />
                ))}
                <button
                  type="button"
                  className="chat-vote-add-option-btn"
                  onClick={handleAddVoteOption}
                >
                  + Добавить вариант
                </button>
              </div>
              <button type="submit" className="chat-vote-submit-btn">
                Создать голосование
              </button>
            </form>
          )}

          <div className="chat-votes-list">
            {votes.length === 0 ? (
              <div className="chat-votes-empty">
                <p>Пока нет активных голосований</p>
                {isHost && <p>Нажмите «Создать», чтобы добавить первое</p>}
              </div>
            ) : (
              votes.map((vote) => {
                const totalVotes = getTotalVotes(vote);
                const userChoice = userVotes[vote.id];

                return (
                  <div key={vote.id} className="chat-vote-card">
                    <div className="chat-vote-card-header">
                      <div className="chat-vote-question">{vote.question}</div>
                      {isHost && (
                        <button
                          type="button"
                          className="chat-vote-delete-btn"
                          title="Удалить голосование"
                          onClick={() => handleDeleteVote(vote.id)}
                        >
                          🗑️
                        </button>
                      )}
                    </div>
                    <div className="chat-vote-options-list">
                      {vote.options.map((option, index) => {
                        const percentage = getPercentage(option.votes || 0, totalVotes);
                        const selected = userChoice === index;

                        return (
                          <div
                            key={index}
                            className={`chat-vote-option ${selected ? 'selected' : ''}`}
                          >
                            <button
                              type="button"
                              className="chat-vote-option-btn"
                              disabled={userChoice !== undefined}
                              onClick={() => handleVote(vote.id, index)}
                            >
                              <span className="chat-vote-option-text">{option.text}</span>
                              <span className="chat-vote-option-count">
                                {option.votes} {totalVotes ? `(${percentage}%)` : ''}
                              </span>
                            </button>
                            <div className="chat-vote-option-bar">
                              <div
                                className="chat-vote-option-bar-fill"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="chat-vote-total">Всего голосов: {totalVotes}</div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      <form className="chat-input-form" onSubmit={handleSendMessage}>
        <button
          type="button"
          className="chat-icon-btn"
          onClick={handleOpenFileDialog}
          title={uploading ? 'Загрузка файла...' : 'Прикрепить файл'}
          disabled={uploading}
        >
          📎
        </button>
        <button
          type="button"
          className="chat-icon-btn"
          onClick={() => setShowVotingPanel((prev) => !prev)}
          title="Опросы и голосования"
        >
          <VotingIcon />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileSelect}
          style={{ display: 'none' }}
        />
        <input
          type="text"
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          placeholder="Введите сообщение..."
          className="chat-input"
          maxLength={500}
        />
        <button type="submit" className="chat-send-btn">
          Отправить
        </button>
      </form>
      <Snackbar 
        open={snackbar.open} 
        message={snackbar.message} 
        type={snackbar.type}
        onClose={() => setSnackbar({ open: false, message: '', type: 'error' })}
      />
    </div>
  );
}

export default Chat;

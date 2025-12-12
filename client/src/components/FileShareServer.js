import React, { useState, useEffect, useRef } from 'react';
import Snackbar from './Snackbar';
import FilePreview from './FilePreview';
import './FileShare.css';

const SERVER_URL = process.env.REACT_APP_SERVER_URL || 'http://localhost:5000';

function FileShareServer({ socket, roomId, userName, isHost }) {
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', type: 'error' });
  const [previewFile, setPreviewFile] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    // Загружаем список файлов при монтировании
    loadFiles();

    // Слушаем события о новых файлах через Socket.io
    socket.on('file-uploaded', (file) => {
      setFiles(prev => {
        // Проверяем, нет ли уже такого файла
        if (prev.find(f => f.id === file.id)) {
          return prev;
        }
        return [...prev, file].sort((a, b) => b.uploadedAt - a.uploadedAt);
      });
    });

    socket.on('file-deleted', ({ fileId }) => {
      setFiles(prev => prev.filter(f => f.id !== fileId));
    });

    return () => {
      socket.off('file-uploaded');
      socket.off('file-deleted');
    };
  }, [socket, roomId]);

  const loadFiles = async () => {
    try {
      const response = await fetch(`${SERVER_URL}/api/rooms/${roomId}/files`);
      if (response.ok) {
        const filesList = await response.json();
        setFiles(filesList.sort((a, b) => b.uploadedAt - a.uploadedAt));
      }
    } catch (error) {
      console.error('Ошибка загрузки списка файлов:', error);
    }
  };

  const showSnackbar = (message, type = 'error') => {
    setSnackbar({ open: true, message, type });
    setTimeout(() => setSnackbar({ open: false, message: '', type: 'error' }), 4000);
  };

  const handleFileSelect = async (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;

    // Проверка размера файла (макс 10MB)
    if (selectedFile.size > 10 * 1024 * 1024) {
      showSnackbar('Файл слишком большой. Максимальный размер: 10MB', 'error');
      return;
    }

    await uploadFile(selectedFile);
    // Очищаем input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const uploadFile = async (file) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('roomId', roomId);
      formData.append('userName', userName);

      const response = await fetch(`${SERVER_URL}/api/upload`, {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Ошибка загрузки');
      }

      const fileInfo = await response.json();
      showSnackbar('Файл успешно загружен', 'success');
    } catch (error) {
      console.error('Ошибка загрузки файла:', error);
      showSnackbar(error.message || 'Ошибка при загрузке файла', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteFile = async (fileId) => {
    if (!window.confirm('Вы уверены, что хотите удалить этот файл?')) {
      return;
    }

    try {
      const response = await fetch(`${SERVER_URL}/api/files/${fileId}?roomId=${roomId}`, {
        method: 'DELETE'
      });

      if (!response.ok) {
        throw new Error('Ошибка удаления файла');
      }

      showSnackbar('Файл удален', 'success');
    } catch (error) {
      console.error('Ошибка удаления файла:', error);
      showSnackbar('Ошибка при удалении файла', 'error');
    }
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const formatDate = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleDownload = async (file) => {
    try {
      // Используем API endpoint для скачивания с правильной обработкой
      const downloadURL = `${SERVER_URL}${file.downloadURL}`;
      console.log('Скачивание файла:', downloadURL);
      
      const response = await fetch(downloadURL, {
        method: 'GET',
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Ошибка ответа сервера:', response.status, errorData);
        throw new Error(`Файл не найден (${response.status})`);
      }

      // Получаем blob
      const blob = await response.blob();
      
      // Создаем URL для скачивания
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.fileName || 'file';
      document.body.appendChild(link);
      link.click();
      
      // Очищаем
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      
      showSnackbar('Файл успешно скачан', 'success');
    } catch (error) {
      console.error('Ошибка скачивания файла:', error);
      showSnackbar(`Ошибка при скачивании файла: ${error.message}`, 'error');
    }
  };

  return (
    <div className="file-share-container">
      <div className="file-share-header">
        <h3>Обмен материалами</h3>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="btn-upload"
          disabled={uploading}
        >
          {uploading ? 'Загрузка...' : '+ Загрузить файл'}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileSelect}
          style={{ display: 'none' }}
        />
      </div>

      <div className="files-list">
        {files.length === 0 ? (
          <div className="files-empty">
            <p>Пока нет загруженных файлов</p>
            <p>Загрузите первый файл для обмена материалами</p>
          </div>
        ) : (
          files.map((file) => (
            <div key={file.id} className="file-item">
              <div className="file-info">
                <div className="file-icon">
                  {file.fileType?.startsWith('image/') ? '🖼️' :
                   file.fileType?.startsWith('video/') ? '🎥' :
                   file.fileType?.startsWith('audio/') ? '🎵' :
                   file.fileType?.includes('pdf') ? '📄' :
                   file.fileType?.includes('word') ? '📝' :
                   file.fileType?.includes('excel') ? '📊' :
                   '📎'}
                </div>
                <div className="file-details">
                  <div className="file-name" title={file.fileName}>
                    {decodeURIComponent(file.fileName || '')}
                  </div>
                  <div className="file-meta">
                    <span>{formatFileSize(file.fileSize)}</span>
                    <span>•</span>
                    <span>Загрузил: {file.uploadedBy}</span>
                    <span>•</span>
                    <span>{formatDate(file.uploadedAt)}</span>
                  </div>
                </div>
              </div>
              <div className="file-actions">
                {(file.fileType?.startsWith('image/') || file.fileType === 'application/pdf' || file.fileName?.toLowerCase().endsWith('.pdf')) && (
                  <button
                    onClick={() => setPreviewFile(file)}
                    className="btn-preview"
                    title="Предпросмотр"
                  >
                    👁️
                  </button>
                )}
                <button
                  onClick={() => handleDownload(file)}
                  className="btn-download"
                  title="Скачать"
                >
                  ⬇️
                </button>
                {(isHost || file.uploadedBy === userName) && (
                  <button
                    onClick={() => handleDeleteFile(file.id)}
                    className="btn-delete"
                    title="Удалить"
                  >
                    🗑️
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {previewFile && (
        <FilePreview 
          file={previewFile} 
          onClose={() => setPreviewFile(null)}
        />
      )}

      <Snackbar 
        open={snackbar.open} 
        message={snackbar.message} 
        type={snackbar.type}
        onClose={() => setSnackbar({ open: false, message: '', type: 'error' })}
      />
    </div>
  );
}

export default FileShareServer;


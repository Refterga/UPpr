import React, { useState, useEffect, useRef } from 'react';
import { storage, db } from '../firebase/config';
import { ref, uploadBytes, getDownloadURL, listAll, deleteObject } from 'firebase/storage';
import { collection, addDoc, query, where, onSnapshot, deleteDoc, doc } from 'firebase/firestore';
import Snackbar from './Snackbar';
import './FileShare.css';

function FileShare({ socket, roomId, userName, isHost }) {
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', type: 'error' });
  const fileInputRef = useRef(null);

  useEffect(() => {
    // Проверяем, что Firebase настроен
    if (!db || !storage) {
      console.warn('⚠️ Firebase не настроен. Файлы не будут загружаться.');
      return;
    }

    // Загружаем список файлов из Firestore
    const filesRef = collection(db, 'roomFiles');
    const q = query(filesRef, where('roomId', '==', roomId));
    
    const unsubscribe = onSnapshot(
      q, 
      (snapshot) => {
        const filesList = [];
        snapshot.forEach((doc) => {
          filesList.push({ id: doc.id, ...doc.data() });
        });
        setFiles(filesList.sort((a, b) => b.uploadedAt - a.uploadedAt));
      },
      (error) => {
        console.error('Ошибка загрузки файлов:', error);
        if (error.code === 'permission-denied') {
          showSnackbar('Нет доступа к файлам. Проверьте настройки Firebase.', 'error');
        }
      }
    );

    return () => unsubscribe();
  }, [roomId, db]);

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
      // Проверяем, что Firebase настроен
      if (!storage || !db) {
        throw new Error('Firebase не настроен. Проверьте конфигурацию.');
      }

      // Создаем уникальное имя файла
      const timestamp = Date.now();
      const sanitizedFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileName = `roomFiles/${roomId}/${timestamp}_${sanitizedFileName}`;
      const storageRef = ref(storage, fileName);

      // Загружаем файл в Firebase Storage
      await uploadBytes(storageRef, file);
      
      // Получаем URL для скачивания
      const downloadURL = await getDownloadURL(storageRef);

      // Сохраняем информацию о файле в Firestore
      await addDoc(collection(db, 'roomFiles'), {
        roomId,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        downloadURL,
        uploadedBy: userName,
        uploadedAt: Date.now(),
        storagePath: fileName
      });

      showSnackbar('Файл успешно загружен', 'success');
    } catch (error) {
      console.error('Ошибка загрузки файла:', error);
      
      // Более информативные сообщения об ошибках
      let errorMessage = 'Ошибка при загрузке файла';
      if (error.code === 'storage/unauthorized') {
        errorMessage = 'Нет доступа к Storage. Проверьте правила безопасности Firebase.';
      } else if (error.code === 'storage/quota-exceeded') {
        errorMessage = 'Превышен лимит хранилища Firebase.';
      } else if (error.message.includes('Firebase не настроен')) {
        errorMessage = 'Firebase не настроен. См. FIREBASE_SETUP.md';
      }
      
      showSnackbar(errorMessage, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteFile = async (fileId, storagePath) => {
    if (!isHost && !window.confirm('Вы уверены, что хотите удалить этот файл?')) {
      return;
    }

    try {
      // Удаляем из Storage
      const storageRef = ref(storage, storagePath);
      await deleteObject(storageRef);

      // Удаляем из Firestore
      await deleteDoc(doc(db, 'roomFiles', fileId));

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

  const handleDownload = (url, fileName) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Проверка доступности Firebase
  const isFirebaseAvailable = db && storage;

  return (
    <div className="file-share-container">
      {!isFirebaseAvailable && (
        <div className="firebase-warning">
          <p>⚠️ Firebase Storage не настроен</p>
          <p>Для работы обмена файлами необходимо настроить Firebase Storage.</p>
          <p>См. инструкцию: <code>FIREBASE_SETUP.md</code></p>
          <p>Приложение работает, но функция обмена файлами недоступна.</p>
        </div>
      )}
      <div className="file-share-header">
        <h3>Обмен материалами</h3>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="btn-upload"
          disabled={uploading || !isFirebaseAvailable}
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
                  <div className="file-name">{file.fileName}</div>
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
                <button
                  onClick={() => handleDownload(file.downloadURL, file.fileName)}
                  className="btn-download"
                  title="Скачать"
                >
                  ⬇️
                </button>
                {(isHost || file.uploadedBy === userName) && (
                  <button
                    onClick={() => handleDeleteFile(file.id, file.storagePath)}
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

      <Snackbar 
        open={snackbar.open} 
        message={snackbar.message} 
        type={snackbar.type}
        onClose={() => setSnackbar({ open: false, message: '', type: 'error' })}
      />
    </div>
  );
}

export default FileShare;


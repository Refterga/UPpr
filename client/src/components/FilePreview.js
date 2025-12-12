import React, { useState } from 'react';
import './FilePreview.css';

const SERVER_URL = process.env.REACT_APP_SERVER_URL || 'http://localhost:5000';

function FilePreview({ file, onClose }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  const isImage = file.fileType?.startsWith('image/');
  const isPDF = file.fileType === 'application/pdf' || file.fileName?.toLowerCase().endsWith('.pdf');

  React.useEffect(() => {
    if (isImage || isPDF) {
      const url = `${SERVER_URL}${file.downloadURL}`;
      setPreviewUrl(url);
      setLoading(false);
    } else {
      setLoading(false);
    }
  }, [file, isImage, isPDF]);

  if (!isImage && !isPDF) {
    return (
      <div className="file-preview-overlay" onClick={onClose}>
        <div className="file-preview-content" onClick={(e) => e.stopPropagation()}>
          <div className="file-preview-header">
            <h3>{file.fileName}</h3>
            <button onClick={onClose} className="close-preview">×</button>
          </div>
          <div className="file-preview-body">
            <p>Предпросмотр недоступен для этого типа файла</p>
            <p className="file-type-info">Тип: {file.fileType || 'неизвестно'}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="file-preview-overlay" onClick={onClose}>
      <div className="file-preview-content" onClick={(e) => e.stopPropagation()}>
        <div className="file-preview-header">
          <h3>{file.fileName}</h3>
          <button onClick={onClose} className="close-preview">×</button>
        </div>
        <div className="file-preview-body">
          {loading && <div className="preview-loading">Загрузка...</div>}
          {error && <div className="preview-error">Ошибка загрузки: {error}</div>}
          {isImage && previewUrl && (
            <img 
              src={previewUrl} 
              alt={file.fileName}
              onLoad={() => setLoading(false)}
              onError={() => {
                setError('Не удалось загрузить изображение');
                setLoading(false);
              }}
              className="preview-image"
            />
          )}
          {isPDF && previewUrl && (
            <iframe
              src={previewUrl}
              title={file.fileName}
              className="preview-pdf"
              onLoad={() => setLoading(false)}
              onError={() => {
                setError('Не удалось загрузить PDF');
                setLoading(false);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default FilePreview;


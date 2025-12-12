import React from 'react';
import './Snackbar.css';

function Snackbar({ message, type = 'error', onClose, open }) {
  if (!open) return null;

  return (
    <div className={`snackbar snackbar-${type}`}>
      <span className="snackbar-message">{message}</span>
      <button className="snackbar-close" onClick={onClose}>×</button>
    </div>
  );
}

export default Snackbar;


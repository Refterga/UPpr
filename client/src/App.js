import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './components/Home';
import './App.css';

// Lazy loading для оптимизации загрузки
const EventRoom = lazy(() => import('./components/EventRoom'));

function App() {
  return (
    <Router
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true
      }}
    >
      <div className="App">
        <Suspense fallback={<div style={{ 
          display: 'flex', 
          justifyContent: 'center', 
          alignItems: 'center', 
          height: '100vh',
          background: 'var(--md-dark-background)',
          color: 'var(--md-dark-on-surface)'
        }}>Загрузка...</div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/room/:roomId" element={<EventRoom />} />
          </Routes>
        </Suspense>
      </div>
    </Router>
  );
}

export default App;


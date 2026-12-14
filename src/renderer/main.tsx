import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installCefBridge } from './lib/cefBridge';
import './styles.css';

installCefBridge();

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

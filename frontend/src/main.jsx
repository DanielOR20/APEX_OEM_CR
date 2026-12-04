import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { runStorageMigrations } from './migrations/storageMigrationRunner.js';
import App from './App.jsx';
import './index.css';

runStorageMigrations();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);

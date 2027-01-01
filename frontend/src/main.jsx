import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './global.css';
import App from './App.jsx';
import { migrateLegacyHashRoute, clearLegacyStorage } from './legacyRoutes';

clearLegacyStorage();
migrateLegacyHashRoute();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

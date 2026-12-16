import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import ServerError from './pages/ServerError/ServerError.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary fallback={<ServerError />}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

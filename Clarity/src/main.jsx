import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import ServerError from './pages/ServerError/ServerError.jsx';

// En la versión solo-landing (VITE_LANDING_ONLY=true) el resto de la aplicación ni se incluye en el paquete.
// La comparación va aquí, no en otro módulo: así el compilador descarta la rama que no se usa.
const { default: App } = import.meta.env.VITE_LANDING_ONLY === 'true' ? await import('./LandingApp.jsx') : await import('./App.jsx');

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary fallback={<ServerError />}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

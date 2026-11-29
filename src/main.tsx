import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import ConfirmationPage from './ConfirmationPage';
import './confirmation.css';
import './index.css';
import './design-system.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {location.hash.startsWith('#confirmar=')?<ConfirmationPage/>:<App/>}
  </StrictMode>
);

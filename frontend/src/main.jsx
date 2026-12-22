import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { HostelProvider } from './context/HostelContext.jsx';
import { InstallProvider } from './context/InstallContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import OfflineBanner from './components/OfflineBanner.jsx';
import UpdatePrompt from './components/UpdatePrompt.jsx';
import { ToastProvider } from './components/ui/Toast.jsx';
import { missingEnv } from './api/supabase';
import i18n from './i18n';
import './index.css';

const root = ReactDOM.createRoot(document.getElementById('root'));

if (missingEnv.length > 0) {
  // Clear message instead of a blank page when a setting is missing
  // (frontend\.env locally, or the Vercel project's Environment Variables)
  root.render(
    <div className="full-page-loading">
      <div className="alert alert-error" role="alert">
        {i18n.t('errors.ENV_MISSING', { names: missingEnv.join(', ') })}
      </div>
    </div>
  );
} else {
  root.render(
    <React.StrictMode>
      <BrowserRouter>
        <ThemeProvider>
          <ToastProvider>
            <InstallProvider>
              <AuthProvider>
                <NotificationProvider>
                  <HostelProvider>
                    <OfflineBanner />
                    <App />
                    <UpdatePrompt />
                  </HostelProvider>
                </NotificationProvider>
              </AuthProvider>
            </InstallProvider>
          </ToastProvider>
        </ThemeProvider>
      </BrowserRouter>
    </React.StrictMode>
  );
}

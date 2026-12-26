import './platform/validation';
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { browserInstallation, registerApplicationWorker } from './platform/BrowserPwa'

browserInstallation()
void registerApplicationWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

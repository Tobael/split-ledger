import './platform/validation';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from './i18n';
import { Recovery } from './components/AppVersion';
import './index.css';

createRoot(document.getElementById('root')!).render(<I18nProvider><Recovery /></I18nProvider>);

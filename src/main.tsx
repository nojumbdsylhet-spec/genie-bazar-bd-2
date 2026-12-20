import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AppErrorBoundary} from './components/AppErrorBoundary.tsx';
import {initNativeAndroid, registerPwaServiceWorker} from './lib/nativeAndroid.ts';
import './index.css';

initNativeAndroid();
registerPwaServiceWorker();

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);

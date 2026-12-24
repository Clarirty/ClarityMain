import { useSyncExternalStore } from 'react';

const subscribe = notify => {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
};

/** Si el navegador tiene conexión, según el propio navegador. */
export default function useOnline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine !== false, () => true);
}

import { auth } from '@/lib/firebase';
// [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
// import api from '@/services/apiService';

// Initialize service worker message handler
export const initializeServiceWorkerHandler = () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', async (event) => {
      console.log('Service worker message received:', event.data);

      if (event.data?.type === 'GET_AUTH_TOKEN') {
        const port = event.ports?.[0];
        // const action = event.data.action;
        // const { taskId, snoozeMinutes } = event.data;

        try {
          const currentUser = auth.currentUser;
          if (!currentUser) {
            port?.postMessage({ success: false, error: 'Not authenticated' });
            return;
          }

          const token = await currentUser.getIdToken();
          port?.postMessage({ success: true, token, userId: currentUser.uid });

          // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
          // const token = localStorage.getItem('token');
          // if (!token) {
          //   event.ports[0].postMessage({ success: false, error: 'Not authenticated' });
          //   return;
          // }
          //
          // if (action === 'complete') {
          //   // Call API to mark task as complete
          //   const response = await api.put(`/tasks/${taskId}`, { isCompleted: true });
          //   event.ports[0].postMessage({ success: true, result: response.data });
          // } else if (action === 'snooze') {
          //   // Call API to snooze reminder
          //   const response = await api.put(`/tasks/${taskId}/snooze`, {
          //     minutes: snoozeMinutes || 10
          //   });
          //   event.ports[0].postMessage({ success: true, result: response.data });
          // }
        } catch (error: any) {
          console.error('Error handling service worker message:', error);
          port?.postMessage({ success: false, error: error.message });
        }
      }
    });

    console.log('Service worker message handler initialized');
  }
};

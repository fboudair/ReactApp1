import React, { useState } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';  // Booking UI
import AdminPanel from './Admin.jsx';  // Admin UI
// Root component controls which "page" is shown
function Root() {
   // Track which page is active. Default to booking.
  const [page, setPage] = useState('booking');  // 'booking' | 'admin'

  return (
    <div>
      {page === 'booking' && <App />}
      {page === 'admin' && <AdminPanel />}
    </div>
  );
}
// React 18 root API; attaches app to <div id="root"></div> in index.html
ReactDOM.createRoot(document.getElementById('root')).render(
   // StrictMode runs some lifecycle/effect code twice in development
  // to help catch side-effect bugs. This is dev-only and does not happen in production.
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);

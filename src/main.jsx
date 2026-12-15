import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import '@fontsource-variable/geist'
import './ui/noche-app.css'
import { IrisCall } from './components/IrisCall.jsx'

// On a computer the app opens on Inicio. Only the bare address is moved: links that ask for a view (/?view=…) and returns from signing in
// (which carry a query or a hash) stay where they are, and so does the phone.
const { pathname, search, hash } = window.location
if (pathname === '/' && !search && !hash && window.innerWidth > 768) window.history.replaceState(null, '', '/inicio')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <App />
      <IrisCall />
    </AuthProvider>
  </StrictMode>,
)

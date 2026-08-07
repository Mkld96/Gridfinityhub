import { Analytics } from "@vercel/analytics/react";
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import GridfinityFootPrototypeView from './components/Workspace/gridfinityPreview/GridfinityFootPrototypeView.jsx'

const showFootPrototype = import.meta.env.VITE_GRIDFINITY_FOOT_PROTOTYPE === '1'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {showFootPrototype ? <GridfinityFootPrototypeView /> : <App />}
    <Analytics />
  </StrictMode>,
  )
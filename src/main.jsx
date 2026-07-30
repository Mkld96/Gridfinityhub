import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import GridfinityFootPrototypeView from './components/Workspace/gridfinityPreview/GridfinityFootPrototypeView.jsx'
import GridfinityLipPrototypeView from './components/Workspace/gridfinityPreview/GridfinityLipPrototypeView.jsx'

const showLipPrototype = import.meta.env.VITE_GRIDFINITY_LIP_PROTOTYPE === '1'
const showFootPrototype = import.meta.env.VITE_GRIDFINITY_FOOT_PROTOTYPE === '1'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {showLipPrototype ? (
      <GridfinityLipPrototypeView />
    ) : showFootPrototype ? (
      <GridfinityFootPrototypeView />
    ) : (
      <App />
    )}
  </StrictMode>,
)

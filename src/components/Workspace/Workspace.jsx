import Scene3D from './Scene3D.jsx'
import './Workspace.css'

export default function Workspace({ modelView, positionOffset, binPreview, cameraFitKey }) {
  return (
    <main className="workspace" aria-label="3D workspace">
      <div className="workspace__viewport">
        <Scene3D
          modelView={modelView}
          positionOffset={positionOffset}
          binPreview={binPreview}
          cameraFitKey={cameraFitKey}
        />
      </div>
    </main>
  )
}

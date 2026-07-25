import ModelDimensions from '../LeftSidebar/ModelDimensions.jsx'
import GridfinityRecommendation from '../LeftSidebar/GridfinityRecommendation.jsx'
import PreviewBinButton from './PreviewBinButton.jsx'
import ModelAnalysisStatus from './ModelAnalysisStatus.jsx'
import '../sidebar-shared.css'
import './RightSidebar.css'

export default function RightSidebar({
  hasModel,
  dimensionsMm,
  gridfinityRecommendation,
  binPreviewActive,
  onToggleBinPreview,
}) {
  return (
    <aside className="sidebar sidebar--right" aria-label="Information">
      <div className="sidebar__header">
        <h2 className="sidebar__title">Information</h2>
      </div>
      <div className="sidebar__content">
        <section className="sidebar__section">
          <h3 className="sidebar__section-title">Model</h3>
          <ModelDimensions dimensionsMm={dimensionsMm} />
        </section>
        <section className="sidebar__section right-sidebar__gridfinity">
          <h3 className="sidebar__section-title">Gridfinity</h3>
          <GridfinityRecommendation recommendation={gridfinityRecommendation} />
          <PreviewBinButton
            disabled={!hasModel || !gridfinityRecommendation}
            active={binPreviewActive}
            onClick={onToggleBinPreview}
          />
        </section>
        <section className="sidebar__section">
          <h3 className="sidebar__section-title">Status</h3>
          <ModelAnalysisStatus
            hasModel={hasModel}
            binPreviewActive={binPreviewActive}
          />
        </section>
      </div>
    </aside>
  )
}

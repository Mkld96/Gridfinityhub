import ModelDimensions from '../LeftSidebar/ModelDimensions.jsx'
import GridfinityRecommendation from '../LeftSidebar/GridfinityRecommendation.jsx'
import ModelAnalysisStatus from './ModelAnalysisStatus.jsx'
import '../sidebar-shared.css'
import './RightSidebar.css'

export default function RightSidebar({
  hasModel,
  dimensionsNumeric,
  gridfinityRecommendation,
}) {
  return (
    <aside className="sidebar sidebar--right" aria-label="Information">
      <div className="sidebar__header">
        <h2 className="sidebar__title">Information</h2>
      </div>
      <div className="sidebar__content">
        <section className="sidebar__section">
          <h3 className="sidebar__section-title">Model</h3>
          <ModelDimensions dimensionsNumeric={dimensionsNumeric} />
        </section>
        <section className="sidebar__section right-sidebar__gridfinity">
          <h3 className="sidebar__section-title">Gridfinity</h3>
          <GridfinityRecommendation recommendation={gridfinityRecommendation} />
        </section>
        <section className="sidebar__section">
          <h3 className="sidebar__section-title">Status</h3>
          <ModelAnalysisStatus hasModel={hasModel} />
        </section>
      </div>
    </aside>
  )
}

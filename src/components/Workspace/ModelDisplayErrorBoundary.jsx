import { Component } from 'react'
import { diagnosticsEnabled } from '../../lib/diagnostics/gridfinityDiagnostics.js'

/**
 * Secondary protection: one malformed display object must not unmount the Canvas.
 */
export default class ModelDisplayErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error) {
    if (diagnosticsEnabled) {
      console.warn('[uploaded-model] display-error', {
        modelId: this.props.modelId ?? null,
        modelName: this.props.modelName ?? null,
        message: error instanceof Error ? error.message : String(error),
      })
    }
    this.props.onDisplayError?.(error)
  }

  render() {
    if (this.state.hasError) {
      return null
    }
    return this.props.children
  }
}

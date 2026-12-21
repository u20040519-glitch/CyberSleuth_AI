// =============================================================================
// CYBERSLEUTH AI - Route error boundary
// =============================================================================
// Wraps the routed outlet so a rendering exception inside any page shows a
// recoverable error state instead of unmounting the whole React tree
// (which previously left the user staring at a blank background).
// =============================================================================

import { Component, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { Button } from '@/ui/Button'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

export class RouteErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error) {
    // Surface the failure in the console for debugging; never swallow it.
    console.error('Route render error:', error)
  }

  render() {
    if (this.state.error) {
      return (
        <div
          role="alert"
          className="panel flex min-h-[50vh] flex-col items-center justify-center gap-4 p-8 text-center"
        >
          <AlertTriangle size={40} className="text-error" />
          <div>
            <h2 className="text-xl font-bold text-main">This section failed to render</h2>
            <p className="mx-auto mt-2 max-w-md break-words text-sm text-secondary">
              {this.state.error.message || 'An unexpected rendering error occurred.'}
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => this.setState({ error: null })}
            className="gap-2"
          >
            <RotateCcw size={14} /> Try again
          </Button>
        </div>
      )
    }
    return this.props.children
  }
}

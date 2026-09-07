import { createRoot } from 'react-dom/client'

/**
 * Composition root. This file and src/composition/** are the only places
 * allowed to reach into the infrastructure layer. See SPEC.md §2.1.
 */
const container = document.getElementById('root')
if (!container) throw new Error('Root container missing')

createRoot(container).render(<p>Recipe Planner</p>)

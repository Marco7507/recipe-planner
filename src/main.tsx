import { createRoot } from 'react-dom/client'
// Self-hosted so the app keeps its typography in airplane mode.
import '@fontsource-variable/inter'
import '@fontsource-variable/fraunces'
import './ui/styles.css'
import { buildContainer } from './composition/container'
import { ContainerProvider } from './ui/container-context'
import { ToastProvider } from './ui/components/toast'
import { UpdateBanner } from './ui/components/update-banner'
import { App } from './ui/app'

/**
 * Composition root entry. This file and src/composition/** are the only places
 * allowed to reach into the infrastructure layer. See SPEC.md §2.1.
 */
const root = document.getElementById('root')
if (!root) {
  throw new Error('Root container missing')
}

const container = buildContainer()
void container.startup()

createRoot(root).render(
  <ContainerProvider container={container}>
    <ToastProvider>
      <UpdateBanner />
      <App />
    </ToastProvider>
  </ContainerProvider>,
)

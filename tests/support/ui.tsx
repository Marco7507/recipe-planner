import { render, type RenderResult } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import type { AppServices } from '../../src/application/app-services'
import { ContainerProvider } from '../../src/ui/container-context'

/**
 * Renders a component with the two things the UI always expects around it: a
 * router and a container. Services are stubs by default — a component test
 * should say what it needs and nothing else.
 */

export function stubServices(overrides: Partial<AppServices> = {}): AppServices {
  const notWired = (name: string) => () => {
    throw new Error(`This test did not stub ${name}`)
  }

  return {
    shoppingList: new Proxy({}, { get: (_, key) => notWired(`shoppingList.${String(key)}`) }),
    recipeBook: new Proxy({}, { get: (_, key) => notWired(`recipeBook.${String(key)}`) }),
    catalog: new Proxy({}, { get: (_, key) => notWired(`catalog.${String(key)}`) }),
    imports: new Proxy({}, { get: (_, key) => notWired(`imports.${String(key)}`) }),
    discover: new Proxy({}, { get: (_, key) => notWired(`discover.${String(key)}`) }),
    statistics: new Proxy({}, { get: (_, key) => notWired(`statistics.${String(key)}`) }),
    backup: new Proxy({}, { get: (_, key) => notWired(`backup.${String(key)}`) }),
    photos: new Proxy({}, { get: (_, key) => notWired(`photos.${String(key)}`) }),
    compressImage: async (source) => source,
    clock: { now: () => 1_700_000_000_000 },
    ...overrides,
  } as AppServices
}

export function renderInApp(
  ui: ReactElement,
  options: { services?: Partial<AppServices> } = {},
): RenderResult {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ContainerProvider container={stubServices(options.services)}>
      <MemoryRouter>{children}</MemoryRouter>
    </ContainerProvider>
  )

  return render(ui, { wrapper })
}

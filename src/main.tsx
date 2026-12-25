import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './styles/tokens.css'
import './styles/base.css'
import App from './App.tsx'
import { Crash } from './ui/Crash.tsx'

// Requests already wait and try again by themselves, so asking twice here would only double the wait.
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Crash>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </Crash>
  </StrictMode>,
)

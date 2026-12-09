import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { RefreshControl } from 'react-native'

const RefreshContext = createContext({
  tick: 0,
  bump: async () => {},
})

export function RefreshProvider({ children }) {
  const [tick, setTick] = useState(0)
  const bump = useCallback(async () => {
    setTick((value) => value + 1)
    await new Promise((resolve) => setTimeout(resolve, 280))
  }, [])
  const value = useMemo(() => ({ tick, bump }), [tick, bump])
  return <RefreshContext.Provider value={value}>{children}</RefreshContext.Provider>
}

export function useRefreshTick() {
  return useContext(RefreshContext).tick
}

export function usePullControl(extraReload) {
  const { bump } = useContext(RefreshContext)
  const [refreshing, setRefreshing] = useState(false)
  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    try {
      await bump()
      if (extraReload) await Promise.resolve(extraReload())
    } finally {
      setRefreshing(false)
    }
  }, [bump, extraReload])
  const refreshControl = useMemo(
    () => (
      <RefreshControl
        refreshing={refreshing}
        onRefresh={onRefresh}
        tintColor="#1F3B5C"
        colors={['#1F3B5C']}
        progressBackgroundColor="#ffffff"
      />
    ),
    [refreshing, onRefresh],
  )
  return { refreshing, onRefresh, refreshControl }
}

import { useNetworkState } from 'expo-network';
import { createContext, useContext, type ReactNode } from 'react';

const OnlineContext = createContext(true);

export function NetworkProvider({ children }: { children: ReactNode }) {
  const state = useNetworkState();
  // Mientras no se sepa el estado, se asume que hay conexión
  const online = state.isConnected !== false && state.isInternetReachable !== false;
  return <OnlineContext.Provider value={online}>{children}</OnlineContext.Provider>;
}

export const useOnline = () => useContext(OnlineContext);

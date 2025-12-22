import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { sepolia } from 'wagmi/chains';

export const config = getDefaultConfig({
  appName: 'SafeMatrix Docs',
  projectId: '11111111111111111111111111111111',
  chains: [sepolia],
  ssr: false,
});

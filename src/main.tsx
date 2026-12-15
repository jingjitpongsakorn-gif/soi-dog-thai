import {createRoot} from 'react-dom/client';
import {Web3Shell} from './components/Web3Shell.tsx';
import {Web3Provider} from './web3/Web3Provider.tsx';
import './index.css';

// Web3Shell renders <App onGameOver beforeRankedStart /> plus the floating web3 panel.
// To run without the web3 layer, render <App /> here instead.
createRoot(document.getElementById('root')!).render(
  <Web3Provider>
    <Web3Shell />
  </Web3Provider>,
);

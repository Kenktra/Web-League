import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(<App />);
}
const boot = document.getElementById('boot');
if (boot) {
  window.setTimeout(() => boot.remove(), 120);
}

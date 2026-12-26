import '@fontsource-variable/inter';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './ErrorBoundary';
import { applyLight } from './light';
import { readSettings } from './settings';
import './styles.css';

// Before the first paint, so that a reload outside never flashes white or blue.
applyLight(readSettings().redLight);

const root = document.getElementById('root');
if (root) createRoot(root).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>);

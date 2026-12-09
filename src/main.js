// Общая точка входа: стили и поведение, которые есть на каждой странице.
import './styles/main.css';
import { initSiteHeader } from './components/site-header.js';

// Флаг для CSS: меню в шапке сворачивается, только если JS действительно работает.
document.documentElement.classList.add('js');
initSiteHeader();

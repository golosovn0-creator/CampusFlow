import {state, addProject, changeStatus, removeProject} from './state.js';
import {readStorage, writeStorage} from './storage.js';
import {render} from './render.js';
async function loadProjects() { /* TODO: storage or fetch('./data/projects.json'), validate, render phases */ }
function bindEvents() { /* TODO: search, filter, reset, retry, dialog, submit, delegated change/click, theme */ }
bindEvents();
loadProjects();

/* ES module wrapper for Vite/ESM games (Таро Судьбы, Дурак, Сканворды, Ателье пуговок). */
import './more-games.js';

export const createMoreGames = (opts) => window.StudioMoreGames.create(opts);
export const FALLBACK_CATALOG = window.StudioMoreGames.FALLBACK_CATALOG;

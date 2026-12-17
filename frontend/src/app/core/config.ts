import { isDevMode } from '@angular/core';

/** Base URL of the .NET API. Change it here if the API runs on another port / host. */
export const API_URL = isDevMode()
  ? 'http://localhost:5080/api'
  : 'https://REPLACE-WITH-RENDER-URL.onrender.com/api';

/** How often the UI asks the server for new notifications / queries (milliseconds). */
export const POLL_MS = 15000;

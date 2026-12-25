// Tells the drawing library to load its fonts from our own site (see hostFonts in vite.config.js).
// It must run before the library loads.
window.EXCALIDRAW_ASSET_PATH = new URL('./excalidraw/', window.location.origin + window.location.pathname).href

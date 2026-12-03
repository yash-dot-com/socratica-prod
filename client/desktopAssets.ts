import { getAssetUrlsByImport } from '@tldraw/assets/imports.vite'

export const desktopAssetUrls = import.meta.env.MODE === 'desktop' ? getAssetUrlsByImport() : undefined

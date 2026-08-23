const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

/**
 * Returns a fully-qualified URL for static assets (e.g. uploaded posters),
 * handling relative backend paths (/uploads/posters/...) and absolute external URLs.
 */
export function getAssetUrl(assetPath?: string | null): string | undefined {
    if (!assetPath) return undefined;
    if (
        assetPath.startsWith('http://') || 
        assetPath.startsWith('https://') || 
        assetPath.startsWith('blob:') || 
        assetPath.startsWith('data:')
    ) {
        return assetPath;
    }
    const cleanPath = assetPath.startsWith('/') ? assetPath : `/${assetPath}`;
    return `${API_BASE_URL}${cleanPath}`;
}

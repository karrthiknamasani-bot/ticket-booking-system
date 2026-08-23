import { v2 as cloudinary } from 'cloudinary';
import { config } from '../config/env.js';

let isConfigured = false;

function ensureCloudinaryConfig(): void {
    if (!isConfigured) {
        if (!config.cloudinaryCloudName || !config.cloudinaryApiKey || !config.cloudinaryApiSecret) {
            throw new Error('CLOUDINARY_CONFIG_ERROR: Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are missing or incomplete.');
        }

        cloudinary.config({
            cloud_name: config.cloudinaryCloudName,
            api_key: config.cloudinaryApiKey,
            api_secret: config.cloudinaryApiSecret,
            secure: true
        });

        isConfigured = true;
    }
}

export interface CloudinaryUploadResult {
    secure_url: string;
    public_id: string;
}

/**
 * Uploads an image buffer directly to Cloudinary under cineticket/posters.
 */
export async function uploadImageBuffer(
    buffer: Buffer,
    folder = 'cineticket/posters'
): Promise<CloudinaryUploadResult> {
    ensureCloudinaryConfig();

    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder,
                resource_type: 'image'
            },
            (error, result) => {
                if (error || !result) {
                    return reject(new Error(`Cloudinary upload failed: ${error?.message || 'Unknown error'}`));
                }
                resolve({
                    secure_url: result.secure_url,
                    public_id: result.public_id
                });
            }
        );

        uploadStream.end(buffer);
    });
}

/**
 * Extracts the public_id from a Cloudinary URL if it belongs to Cloudinary.
 * Example URL: https://res.cloudinary.com/demo/image/upload/v1234567890/cineticket/posters/abcd.webp
 * Output: cineticket/posters/abcd
 */
export function extractCloudinaryPublicId(url?: string | null): string | null {
    if (!url || typeof url !== 'string' || !url.includes('res.cloudinary.com')) {
        return null;
    }

    try {
        const uploadIndex = url.indexOf('/upload/');
        if (uploadIndex === -1) return null;

        let pathAfterUpload = url.substring(uploadIndex + '/upload/'.length);

        // Remove optional transformations and version e.g. "v1234567890/" or "c_fill,w_300/v1234567890/"
        const segments = pathAfterUpload.split('/');
        const cleanSegments = segments.filter(seg => !/^v\d+$/.test(seg) && !seg.includes(','));
        const publicPathWithExt = cleanSegments.join('/');

        // Strip file extension
        const dotIndex = publicPathWithExt.lastIndexOf('.');
        return dotIndex !== -1 ? publicPathWithExt.substring(0, dotIndex) : publicPathWithExt;
    } catch {
        return null;
    }
}

/**
 * Deletes an image from Cloudinary by its public_id.
 * Fails safely without throwing unhandled exceptions.
 */
export async function deleteCloudinaryImage(urlOrPublicId?: string | null): Promise<void> {
    if (!urlOrPublicId) return;

    try {
        ensureCloudinaryConfig();
        const publicId = urlOrPublicId.startsWith('http') 
            ? extractCloudinaryPublicId(urlOrPublicId) 
            : urlOrPublicId;

        if (publicId) {
            await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
        }
    } catch (err: any) {
        // Safe catch: Cloudinary deletion failure should never block application operations
        console.warn('Cloudinary asset cleanup notice:', err.message);
    }
}

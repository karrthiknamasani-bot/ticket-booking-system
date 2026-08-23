import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'posters');

// Ensure upload directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
        cb(null, UPLOAD_DIR);
    },
    filename: (_req, file, cb) => {
        const uniqueId = crypto.randomUUID();
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${uniqueId}${ext}`);
    }
});

const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export const posterUpload = multer({
    storage,
    limits: {
        fileSize: 5 * 1024 * 1024 // 5 MB maximum
    },
    fileFilter: (_req, file, cb) => {
        if (!allowedMimes.includes(file.mimetype.toLowerCase())) {
            return cb(new Error('INVALID_FILE_TYPE: Only JPG, PNG, and WebP images are allowed.'));
        }
        cb(null, true);
    }
});

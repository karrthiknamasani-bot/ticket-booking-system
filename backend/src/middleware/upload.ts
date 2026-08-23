import multer from 'multer';

const storage = multer.memoryStorage();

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

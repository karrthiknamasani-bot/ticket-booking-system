import 'dotenv/config';

export const config = {
    port: parseInt(process.env.PORT || '3000', 10),
    databaseUrl: process.env.DATABASE_URL,
    jwtSecret: process.env.JWT_SECRET,
    holdTtlSeconds: parseInt(process.env.HOLD_TTL_SECONDS || '900', 10),
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
    brevoApiKey: process.env.BREVO_API_KEY || '',
    brevoFromEmail: process.env.BREVO_FROM_EMAIL || 'cineticket7@gmail.com',
    brevoFromName: process.env.BREVO_FROM_NAME || 'CineTicket',
    appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:5173',
    cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
    cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || ''
};

if (!config.databaseUrl) {
    console.error('FATAL ERROR: DATABASE_URL environment variable is missing.');
    process.exit(1);
}

if (!config.jwtSecret) {
    console.error('FATAL ERROR: JWT_SECRET environment variable is missing. Halting securely.');
    process.exit(1);
}

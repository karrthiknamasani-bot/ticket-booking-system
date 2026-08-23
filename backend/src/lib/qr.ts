export function generateQRDataURI(bookingReference: string): string {
    // Generate a simple deterministic SVG that encodes the booking reference
    // This complies with "deterministic mock QR/SVG/data representation"
    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="150" height="150" viewBox="0 0 150 150">
            <rect width="150" height="150" fill="white"/>
            <!-- Outer border simulating QR scanner alignment block -->
            <rect x="10" y="10" width="40" height="40" fill="black"/>
            <rect x="20" y="20" width="20" height="20" fill="white"/>
            <!-- Bottom-left scanner block -->
            <rect x="10" y="100" width="40" height="40" fill="black"/>
            <rect x="20" y="110" width="20" height="20" fill="white"/>
            <!-- Top-right scanner block -->
            <rect x="100" y="10" width="40" height="40" fill="black"/>
            <rect x="110" y="20" width="20" height="20" fill="white"/>
            <!-- Mock barcode payload dots -->
            <rect x="60" y="60" width="10" height="10" fill="black"/>
            <rect x="80" y="60" width="10" height="10" fill="black"/>
            <rect x="60" y="80" width="10" height="10" fill="black"/>
            <rect x="80" y="80" width="10" height="10" fill="black"/>
            <!-- Text representation for visual verification of encoded value -->
            <text x="75" y="145" font-family="monospace" font-size="8" text-anchor="middle" fill="black">${bookingReference}</text>
        </svg>
    `.trim();
    
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

import QRCode from 'qrcode';

export async function generateQRPNGDataURI(bookingReference: string): Promise<string> {
    try {
        return await QRCode.toDataURL(bookingReference, {
            width: 250,
            margin: 2,
            color: {
                dark: '#000000',
                light: '#ffffff'
            }
        });
    } catch {
        return generateQRDataURI(bookingReference);
    }
}


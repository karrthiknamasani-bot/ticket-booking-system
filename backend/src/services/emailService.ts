import { config } from '../config/env.js';
import { generateQRPNGDataURI } from '../lib/qr.js';

export interface BookingConfirmationEmailData {
    to: string;
    bookingId: string;
    bookingReference: string;
    eventTitle: string;
    eventType: string;
    eventPosterUrl?: string | null;
    startTime: string | Date;
    endTime: string | Date;
    venueName: string;
    seats: Array<{
        row: string;
        col: string | number;
        categoryName?: string;
        priceMinor?: number;
    }>;
    totalAmountMinor: number;
}

export interface CancellationEmailData {
    to: string;
    bookingId: string;
    bookingReference: string;
    eventTitle: string;
    eventType: string;
    eventPosterUrl?: string | null;
    startTime: string | Date;
    endTime: string | Date;
    venueName: string;
    seats: Array<{
        row: string;
        col: string | number;
        categoryName?: string;
        priceMinor?: number;
    }>;
    totalAmountMinor: number;
}

export interface WaitlistOfferEmailData {
    to: string;
    offerId: string;
    token: string;
    eventTitle: string;
    eventType?: string;
    eventPosterUrl?: string | null;
    venueName: string;
    categoryName: string;
    quantity: number;
    seats: Array<{
        row: string;
        col: string | number;
        categoryName?: string;
        priceMinor?: number;
    }>;
    priceMinor: number;
    totalAmountMinor?: number;
    startTime?: string | Date;
    endTime?: string | Date;
    expiresAt: string | Date;
    bookingLink: string;
}

export interface PasswordResetEmailData {
    to: string;
    resetLink: string;
    expiresInMinutes?: number;
}

export interface SendEmailOptions {
    to: string;
    subject: string;
    html: string;
    text?: string;
    attachments?: Array<{
        name: string;
        content: string; // Base64 or URL
    }>;
}

export class EmailService {
    private mockDispatcher: ((options: SendEmailOptions) => Promise<{ success: boolean; id?: string; error?: string }>) | null = null;

    setMockDispatcher(dispatcher: ((options: SendEmailOptions) => Promise<{ success: boolean; id?: string; error?: string }>) | null) {
        this.mockDispatcher = dispatcher;
    }

    // Backward-compatible method for mock injection in tests
    setClient(client: any) {
        if (client && typeof client.send === 'function') {
            this.mockDispatcher = client.send;
        } else if (client && client.emails && typeof client.emails.send === 'function') {
            this.mockDispatcher = async (opts) => {
                const res = await client.emails.send({
                    to: [opts.to],
                    subject: opts.subject,
                    html: opts.html,
                    text: opts.text
                });
                if (res.error) {
                    return { success: false, error: res.error.message || JSON.stringify(res.error) };
                }
                return { success: true, id: res.data?.id || 'mock_id' };
            };
        } else {
            this.mockDispatcher = client;
        }
    }

    async sendEmail(params: SendEmailOptions): Promise<{ success: boolean; id?: string; error?: string }> {
        // If explicit test mock dispatcher is set, invoke it
        if (this.mockDispatcher) {
            return this.mockDispatcher(params);
        }

        const isTestDummy = params.to.endsWith('@test.com') || params.to.endsWith('.test') || params.to.endsWith('@example.com') || process.env.NODE_ENV === 'test';

        if (isTestDummy) {
            return {
                success: true,
                id: `brevo_test_mock_${Date.now()}`
            };
        }

        if (!config.brevoApiKey) {
            return {
                success: false,
                error: 'Brevo API key is not configured'
            };
        }

        try {
            const payload: any = {
                sender: {
                    name: config.brevoFromName || 'CineTicket',
                    email: config.brevoFromEmail
                },
                to: [
                    {
                        email: params.to
                    }
                ],
                subject: params.subject,
                htmlContent: params.html
            };

            if (params.text) {
                payload.textContent = params.text;
            }

            if (params.attachments && params.attachments.length > 0) {
                payload.attachment = params.attachments;
            }

            const response = await fetch('https://api.brevo.com/v3/smtp/email', {
                method: 'POST',
                headers: {
                    'api-key': config.brevoApiKey,
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                let errorMessage = `Brevo API error (${response.status})`;
                try {
                    const errorJson: any = await response.json();
                    if (errorJson.message) {
                        errorMessage = errorJson.message;
                    } else if (errorJson.code) {
                        errorMessage = `Brevo error [${errorJson.code}]`;
                    }
                } catch {
                    // response body wasn't JSON
                }

                // Safe diagnostic logging (mask email, never log API key)
                const maskedEmail = params.to.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => `${a}${'*'.repeat(Math.max(1, b.length))}${c}`);
                if (process.env.NODE_ENV !== 'test') {
                    console.error(`Email provider: Brevo | Recipient: ${maskedEmail} | Status: FAILED | Reason: ${errorMessage}`);
                }

                return {
                    success: false,
                    error: errorMessage
                };
            }

            const data: any = await response.json();
            const messageId = data?.messageId || data?.id || `brevo_${Date.now()}`;

            const maskedEmail = params.to.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => `${a}${'*'.repeat(Math.max(1, b.length))}${c}`);
            if (process.env.NODE_ENV !== 'test') {
                console.log(`Email provider: Brevo | Recipient: ${maskedEmail} | Message ID: ${messageId} | Status: SENT`);
            }

            return {
                success: true,
                id: messageId
            };
        } catch (err: any) {
            const maskedEmail = params.to.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => `${a}${'*'.repeat(Math.max(1, b.length))}${c}`);
            if (process.env.NODE_ENV !== 'test') {
                console.error(`Email provider: Brevo | Recipient: ${maskedEmail} | Status: FAILED | Reason: ${err.message || 'Network error'}`);
            }
            return {
                success: false,
                error: err.message || 'Failed to dispatch email via Brevo'
            };
        }
    }

    async sendBookingConfirmation(data: BookingConfirmationEmailData): Promise<{ success: boolean; id?: string; error?: string }> {
        const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(data.bookingReference)}`;
        const ticketUrl = `${config.appBaseUrl}/bookings/${data.bookingId}/ticket`;
        const formattedDate = new Date(data.startTime).toLocaleDateString('en-IN', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });
        const formattedTime = `${new Date(data.startTime).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit'
        })} - ${new Date(data.endTime).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit'
        })}`;
        const formattedTotal = new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0
        }).format(data.totalAmountMinor / 100);

        const seatListHtml = data.seats
            .map(s => `<span style="display:inline-block;background:#1e222d;color:#e2e8f0;padding:4px 10px;border-radius:6px;font-size:12px;margin:3px 4px 3px 0;border:1px solid #333a4d;">Seat ${s.row}${s.col}${s.categoryName ? ` · ${s.categoryName}` : ''}</span>`)
            .join(' ');

        // Check if poster is an accessible public URL (not localhost / relative which Gmail proxy cannot reach)
        const isPublicPoster = data.eventPosterUrl && 
            data.eventPosterUrl.startsWith('http') && 
            !data.eventPosterUrl.includes('localhost') && 
            !data.eventPosterUrl.includes('127.0.0.1');

        const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>CineTicket — Booking Confirmed</title>
</head>
<body style="margin:0;padding:0;background-color:#08090c;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f5f7fa;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#08090c;padding:32px 16px;">
        <tr>
            <td align="center">
                <table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background-color:#111318;border-radius:16px;border:1px solid #272b35;overflow:hidden;box-shadow:0 20px 40px rgba(0,0,0,0.6);">
                    
                    <!-- Header -->
                    <tr>
                        <td style="padding:28px 32px;background:linear-gradient(135deg,#171a21,#111318);border-bottom:1px solid #272b35;">
                            <table width="100%" cellpadding="0" cellspacing="0">
                                <tr>
                                    <td>
                                        <div style="font-size:22px;font-weight:800;letter-spacing:-0.5px;color:#ffffff;">
                                            Cine<span style="color:#7c5cff;">Ticket</span>
                                        </div>
                                    </td>
                                    <td align="right">
                                        <span style="background:rgba(34,197,94,0.15);color:#4ade80;border:1px solid rgba(34,197,94,0.3);padding:4px 12px;border-radius:20px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">
                                            Confirmed
                                        </span>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Main Content -->
                    <tr>
                        <td style="padding:32px;">
                            <h1 style="margin:0 0 8px 0;font-size:22px;font-weight:700;color:#ffffff;line-height:1.3;">
                                Your booking is confirmed!
                            </h1>
                            <p style="margin:0 0 24px 0;font-size:14px;color:#9ca3af;line-height:1.5;">
                                Thank you for booking with CineTicket. Present this digital ticket or QR code upon arrival at the venue.
                            </p>

                            <!-- Event Details Card -->
                            <table width="100%" cellpadding="0" cellspacing="0" style="background:#171a21;border-radius:12px;border:1px solid #272b35;margin-bottom:24px;">
                                <tr>
                                    <td style="padding:20px;">
                                        ${isPublicPoster ? `
                                        <div style="margin-bottom:16px;text-align:center;">
                                            <img src="${data.eventPosterUrl}" alt="${data.eventTitle}" style="max-width:100%;max-height:220px;border-radius:8px;border:1px solid #272b35;display:inline-block;" />
                                        </div>
                                        ` : ''}
                                        <div style="font-size:11px;font-weight:700;color:#7c5cff;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">
                                            ${data.eventType}
                                        </div>
                                        <div style="font-size:18px;font-weight:700;color:#ffffff;margin-bottom:14px;">
                                            ${data.eventTitle}
                                        </div>
                                        
                                        <table width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;color:#9ca3af;">
                                            <tr>
                                                <td style="padding:4px 0;width:24px;vertical-align:top;">📅</td>
                                                <td style="padding:4px 0;"><strong style="color:#e2e8f0;">Date:</strong> ${formattedDate}</td>
                                            </tr>
                                            <tr>
                                                <td style="padding:4px 0;width:24px;vertical-align:top;">⏰</td>
                                                <td style="padding:4px 0;"><strong style="color:#e2e8f0;">Time:</strong> ${formattedTime}</td>
                                            </tr>
                                            <tr>
                                                <td style="padding:4px 0;width:24px;vertical-align:top;">📍</td>
                                                <td style="padding:4px 0;"><strong style="color:#e2e8f0;">Venue:</strong> ${data.venueName}</td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>

                            <!-- Booking Reference & QR Code Section -->
                            <table width="100%" cellpadding="0" cellspacing="0" style="background:#171a21;border-radius:12px;border:1px solid #272b35;margin-bottom:24px;text-align:center;">
                                <tr>
                                    <td style="padding:24px;">
                                        <div style="font-size:12px;font-weight:600;color:#9ca3af;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">
                                            Booking Reference
                                        </div>
                                        <div style="font-size:24px;font-weight:800;letter-spacing:2px;color:#7c5cff;font-family:monospace;margin-bottom:16px;">
                                            ${data.bookingReference}
                                        </div>
                                        <div style="display:inline-block;padding:12px;background:#ffffff;border-radius:12px;box-shadow:0 4px 12px rgba(0,0,0,0.3);margin-bottom:12px;">
                                            <img src="${qrImageUrl}" alt="Ticket QR Code" width="160" height="160" style="display:block;border:0;" />
                                        </div>
                                        <div style="font-size:11px;color:#6b7280;">
                                            Scan for contactless entry verification
                                        </div>
                                    </td>
                                </tr>
                            </table>

                            <!-- Seats & Summary -->
                            <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                                <tr>
                                    <td style="padding-bottom:8px;font-size:13px;color:#9ca3af;font-weight:600;">
                                        Reserved Seats (${data.seats.length})
                                    </td>
                                </tr>
                                <tr>
                                    <td style="padding-bottom:16px;">
                                        ${seatListHtml}
                                    </td>
                                </tr>
                                <tr>
                                    <td style="border-top:1px solid #272b35;padding-top:16px;">
                                        <table width="100%" cellpadding="0" cellspacing="0">
                                            <tr>
                                                <td style="font-size:15px;font-weight:600;color:#9ca3af;">
                                                    Total Amount Paid
                                                </td>
                                                <td align="right" style="font-size:20px;font-weight:800;color:#ffffff;">
                                                    ${formattedTotal}
                                                </td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>

                            <!-- Action Button -->
                            <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:12px;">
                                <tr>
                                    <td align="center">
                                        <a href="${ticketUrl}" style="display:inline-block;width:100%;max-width:320px;padding:14px 24px;background:#7c5cff;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;border-radius:10px;text-align:center;box-sizing:border-box;">
                                            View Digital Ticket
                                        </a>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="padding:20px 32px;background:#0d0e12;border-top:1px solid #272b35;text-align:center;font-size:11px;color:#6b7280;line-height:1.5;">
                            This is an automated transactional booking confirmation from CineTicket.<br>
                            Need help? Contact support or manage your booking directly on CineTicket.
                        </td>
                    </tr>

                </table>
            </td>
        </tr>
    </table>
</body>
</html>
`.trim();

        return this.sendEmail({
            to: data.to,
            subject: 'CineTicket — Booking Confirmed',
            html,
            text: `Your CineTicket booking is confirmed! Ref: ${data.bookingReference}. Event: ${data.eventTitle}. Seats: ${data.seats.map(s => `${s.row}${s.col}`).join(', ')}. View your digital ticket at: ${ticketUrl}`
        });
    }

    async sendCancellationConfirmation(data: CancellationEmailData): Promise<{ success: boolean; id?: string; error?: string }> {
        const bookingsUrl = `${config.appBaseUrl}/bookings`;
        const formattedDate = new Date(data.startTime).toLocaleDateString('en-IN', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });
        const formattedTime = `${new Date(data.startTime).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit'
        })} - ${new Date(data.endTime).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit'
        })}`;
        const formattedTotal = new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0
        }).format(data.totalAmountMinor / 100);

        const seatListHtml = data.seats
            .map(s => `<span style="display:inline-block;background:#26181b;color:#fca5a5;padding:4px 10px;border-radius:6px;font-size:12px;margin:3px 4px 3px 0;border:1px solid #451a1a;">Seat ${s.row}${s.col}${s.categoryName ? ` · ${s.categoryName}` : ''}</span>`)
            .join(' ');

        const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>CineTicket — Booking Cancellation Confirmed</title>
</head>
<body style="margin:0;padding:0;background-color:#08090c;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f5f7fa;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#08090c;padding:32px 16px;">
        <tr>
            <td align="center">
                <table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background-color:#111318;border-radius:16px;border:1px solid #272b35;overflow:hidden;box-shadow:0 20px 40px rgba(0,0,0,0.6);">
                    
                    <!-- Header -->
                    <tr>
                        <td style="padding:28px 32px;background:linear-gradient(135deg,#171a21,#111318);border-bottom:1px solid #272b35;">
                            <table width="100%" cellpadding="0" cellspacing="0">
                                <tr>
                                    <td>
                                        <div style="font-size:22px;font-weight:800;letter-spacing:-0.5px;color:#ffffff;">
                                            Cine<span style="color:#7c5cff;">Ticket</span>
                                        </div>
                                    </td>
                                    <td align="right">
                                        <span style="background:rgba(239,68,68,0.15);color:#f87171;border:1px solid rgba(239,68,68,0.3);padding:4px 12px;border-radius:20px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">
                                            Cancelled
                                        </span>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Main Content -->
                    <tr>
                        <td style="padding:32px;">
                            <h1 style="margin:0 0 8px 0;font-size:22px;font-weight:700;color:#ffffff;line-height:1.3;">
                                Your booking cancellation has been confirmed.
                            </h1>
                            <p style="margin:0 0 24px 0;font-size:14px;color:#9ca3af;line-height:1.5;">
                                Your booking has been successfully cancelled. Your selected seats have been released back to availability.
                            </p>

                            <!-- Event Details Card -->
                            <table width="100%" cellpadding="0" cellspacing="0" style="background:#171a21;border-radius:12px;border:1px solid #272b35;margin-bottom:24px;">
                                <tr>
                                    <td style="padding:20px;">
                                        <div style="font-size:11px;font-weight:700;color:#ef4444;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">
                                            ${data.eventType} · CANCELLED
                                        </div>
                                        <div style="font-size:18px;font-weight:700;color:#ffffff;margin-bottom:14px;">
                                            ${data.eventTitle}
                                        </div>
                                        
                                        <table width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;color:#9ca3af;">
                                            <tr>
                                                <td style="padding:4px 0;width:24px;vertical-align:top;">📅</td>
                                                <td style="padding:4px 0;"><strong style="color:#e2e8f0;">Date:</strong> ${formattedDate}</td>
                                            </tr>
                                            <tr>
                                                <td style="padding:4px 0;width:24px;vertical-align:top;">⏰</td>
                                                <td style="padding:4px 0;"><strong style="color:#e2e8f0;">Time:</strong> ${formattedTime}</td>
                                            </tr>
                                            <tr>
                                                <td style="padding:4px 0;width:24px;vertical-align:top;">📍</td>
                                                <td style="padding:4px 0;"><strong style="color:#e2e8f0;">Venue:</strong> ${data.venueName}</td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>

                            <!-- Booking Reference Section -->
                            <table width="100%" cellpadding="0" cellspacing="0" style="background:#171a21;border-radius:12px;border:1px solid #272b35;margin-bottom:24px;">
                                <tr>
                                    <td style="padding:20px;">
                                        <div style="font-size:12px;font-weight:600;color:#9ca3af;text-transform:uppercase;letter-spacing:1px;margin-bottom:4px;">
                                            Booking Reference
                                        </div>
                                        <div style="font-size:20px;font-weight:800;letter-spacing:1px;color:#ef4444;font-family:monospace;margin-bottom:12px;">
                                            ${data.bookingReference}
                                        </div>
                                        <div style="font-size:13px;color:#9ca3af;margin-bottom:6px;">
                                            <strong>Cancelled Seats:</strong>
                                        </div>
                                        <div style="margin-bottom:12px;">
                                            ${seatListHtml}
                                        </div>
                                        <div style="font-size:13px;color:#9ca3af;">
                                            <strong>Original Booking Amount:</strong> <span style="color:#ffffff;font-weight:700;">${formattedTotal}</span>
                                        </div>
                                    </td>
                                </tr>
                            </table>

                            <!-- Notice Alert -->
                            <div style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.25);border-radius:10px;padding:14px 16px;margin-bottom:24px;font-size:13px;color:#fca5a5;line-height:1.4;">
                                ⚠️ <strong>Note:</strong> Your selected seats have been released and this digital ticket is no longer valid for venue admission.
                            </div>

                            <!-- CTA Button -->
                            <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:12px;">
                                <tr>
                                    <td align="center">
                                        <a href="${bookingsUrl}" target="_blank" style="display:inline-block;width:100%;padding:14px 24px;background:#1e222d;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;border-radius:10px;text-align:center;box-sizing:border-box;border:1px solid #333a4d;">
                                            View My Bookings
                                        </a>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="padding:20px 32px;background:#0d0e12;border-top:1px solid #272b35;text-align:center;font-size:11px;color:#6b7280;line-height:1.5;">
                            This is an automated transactional cancellation confirmation from CineTicket.<br>
                            Need help? Contact support or manage your bookings directly on CineTicket.
                        </td>
                    </tr>

                </table>
            </td>
        </tr>
    </table>
</body>
</html>
`.trim();

        return this.sendEmail({
            to: data.to,
            subject: 'CineTicket — Booking Cancellation Confirmed',
            html,
            text: `Your CineTicket booking cancellation has been confirmed. Ref: ${data.bookingReference}. Event: ${data.eventTitle}. Seats released: ${data.seats.map(s => `${s.row}${s.col}`).join(', ')}.`
        });
    }

    async sendWaitlistOffer(data: WaitlistOfferEmailData): Promise<{ success: boolean; id?: string; error?: string }> {
        const formattedDate = data.startTime ? new Date(data.startTime).toLocaleDateString('en-IN', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        }) : 'Upcoming';
        
        const formattedTime = data.startTime && data.endTime ? `${new Date(data.startTime).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit'
        })} - ${new Date(data.endTime).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit'
        })}` : 'Scheduled Time';

        const totalAmountMinor = data.totalAmountMinor || (data.priceMinor * (data.quantity || 1));
        const formattedTotal = new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0
        }).format(totalAmountMinor / 100);

        const formattedExpiry = new Date(data.expiresAt).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });

        const seatListHtml = (data.seats && data.seats.length > 0)
            ? data.seats.map(s => `<span style="display:inline-block;background:#2d1e45;color:#d8b4fe;padding:4px 10px;border-radius:6px;font-size:12px;margin:3px 4px 3px 0;border:1px solid #581c87;">Seat ${s.row}${s.col}${s.categoryName ? ` · ${s.categoryName}` : ''}</span>`).join(' ')
            : `<span style="display:inline-block;background:#2d1e45;color:#d8b4fe;padding:4px 10px;border-radius:6px;font-size:12px;margin:3px 4px 3px 0;border:1px solid #581c87;">${data.quantity} × ${data.categoryName} Seat(s)</span>`;

        const isPublicPoster = data.eventPosterUrl && 
            data.eventPosterUrl.startsWith('http') && 
            !data.eventPosterUrl.includes('localhost') && 
            !data.eventPosterUrl.includes('127.0.0.1');

        const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>🎟️ Tickets are available — CineTicket</title>
</head>
<body style="margin:0;padding:0;background-color:#08090c;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f5f7fa;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#08090c;padding:32px 16px;">
        <tr>
            <td align="center">
                <table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background-color:#111318;border-radius:16px;border:1px solid #272b35;overflow:hidden;box-shadow:0 20px 40px rgba(0,0,0,0.6);">
                    
                    <!-- Header -->
                    <tr>
                        <td style="padding:28px 32px;background:linear-gradient(135deg,#1e1b4b,#111318);border-bottom:1px solid #272b35;">
                            <table width="100%" cellpadding="0" cellspacing="0">
                                <tr>
                                    <td>
                                        <div style="font-size:22px;font-weight:800;letter-spacing:-0.5px;color:#ffffff;">
                                            Cine<span style="color:#7c5cff;">Ticket</span>
                                        </div>
                                    </td>
                                    <td align="right">
                                        <span style="background:rgba(124,92,255,0.15);color:#a78bfa;border:1px solid rgba(124,92,255,0.3);padding:4px 12px;border-radius:20px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">
                                            Waitlist Offer
                                        </span>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Main Content -->
                    <tr>
                        <td style="padding:32px;">
                            <h1 style="margin:0 0 8px 0;font-size:22px;font-weight:700;color:#ffffff;line-height:1.3;">
                                Good news! Tickets are now available for you.
                            </h1>
                            <p style="margin:0 0 20px 0;font-size:14px;color:#9ca3af;line-height:1.5;">
                                You were next in line on the <strong style="color:#e2e8f0;">${data.categoryName}</strong> waitlist. You requested ${data.quantity} ticket(s) and they have been temporarily reserved for your booking.
                            </p>

                            <!-- Event Details Card -->
                            <table width="100%" cellpadding="0" cellspacing="0" style="background:#171a21;border-radius:12px;border:1px solid #272b35;margin-bottom:24px;">
                                <tr>
                                    <td style="padding:20px;">
                                        ${isPublicPoster ? `
                                        <div style="margin-bottom:16px;text-align:center;">
                                            <img src="${data.eventPosterUrl}" alt="${data.eventTitle}" style="max-width:100%;max-height:220px;border-radius:8px;border:1px solid #272b35;display:inline-block;" />
                                        </div>
                                        ` : ''}
                                        <div style="font-size:11px;font-weight:700;color:#a78bfa;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">
                                            ${data.eventType || 'MOVIE'} · EXCLUSIVE WAITLIST OFFER
                                        </div>
                                        <div style="font-size:18px;font-weight:700;color:#ffffff;margin-bottom:14px;">
                                            ${data.eventTitle}
                                        </div>
                                        
                                        <table width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;color:#9ca3af;">
                                            <tr>
                                                <td style="padding:4px 0;width:24px;vertical-align:top;">📍</td>
                                                <td style="padding:4px 0;"><strong style="color:#e2e8f0;">Theatre / Venue:</strong> ${data.venueName}</td>
                                            </tr>
                                            <tr>
                                                <td style="padding:4px 0;width:24px;vertical-align:top;">📅</td>
                                                <td style="padding:4px 0;"><strong style="color:#e2e8f0;">Date:</strong> ${formattedDate}</td>
                                            </tr>
                                            <tr>
                                                <td style="padding:4px 0;width:24px;vertical-align:top;">⏰</td>
                                                <td style="padding:4px 0;"><strong style="color:#e2e8f0;">Time:</strong> ${formattedTime}</td>
                                            </tr>
                                            <tr>
                                                <td style="padding:4px 0;width:24px;vertical-align:top;">🎟️</td>
                                                <td style="padding:4px 0;"><strong style="color:#e2e8f0;">Category & Tickets:</strong> ${data.quantity} × ${data.categoryName}</td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>

                            <!-- Reservation Summary -->
                            <table width="100%" cellpadding="0" cellspacing="0" style="background:#171a21;border-radius:12px;border:1px solid #272b35;margin-bottom:24px;">
                                <tr>
                                    <td style="padding:20px;">
                                        <div style="font-size:12px;font-weight:600;color:#9ca3af;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">
                                            Assigned Seats (${data.quantity})
                                        </div>
                                        <div style="margin-bottom:12px;">
                                            ${seatListHtml}
                                        </div>
                                        <div style="border-top:1px solid #272b35;padding-top:12px;display:flex;justify-content:space-between;align-items:center;">
                                            <span style="font-size:14px;color:#9ca3af;font-weight:600;">Total Amount:</span>
                                            <span style="font-size:18px;font-weight:800;color:#ffffff;float:right;">${formattedTotal}</span>
                                        </div>
                                    </td>
                                </tr>
                            </table>

                            <!-- Urgent Expiry Notice -->
                            <div style="background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.3);border-radius:10px;padding:14px 16px;margin-bottom:24px;font-size:13px;color:#fcd34d;line-height:1.4;">
                                ⏳ <strong>Time-Limited Offer:</strong> You have 10 minutes to complete your booking (offer expires at <strong>${formattedExpiry}</strong>). If you do not complete payment, your temporary hold will expire and the tickets will automatically be offered to the next waitlisted customer.
                            </div>

                            <!-- CTA Button -->
                            <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:12px;">
                                <tr>
                                    <td align="center">
                                        <a href="${data.bookingLink}" style="display:inline-block;width:100%;padding:16px 24px;background:linear-gradient(135deg,#7c5cff,#6366f1);color:#ffffff;text-decoration:none;font-size:15px;font-weight:800;border-radius:10px;text-align:center;box-sizing:border-box;box-shadow:0 4px 20px rgba(124,92,255,0.4);">
                                            COMPLETE BOOKING
                                        </a>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="padding:20px 32px;background:#0d0e12;border-top:1px solid #272b35;text-align:center;font-size:11px;color:#6b7280;line-height:1.5;">
                            This is an automated transactional waitlist offer notification from CineTicket.<br>
                            If you did not request to join this waitlist, you can safely ignore this email.
                        </td>
                    </tr>

                </table>
            </td>
        </tr>
    </table>
</body>
</html>
`.trim();

        return this.sendEmail({
            to: data.to,
            subject: '🎟️ Tickets are available — CineTicket',
            html,
            text: `Good news! ${data.quantity} ticket(s) in ${data.categoryName} are now available for you for ${data.eventTitle} at ${data.venueName}. Complete your booking before ${formattedExpiry} at: ${data.bookingLink}`
        });
    }

    async sendPasswordResetEmail(data: PasswordResetEmailData): Promise<{ success: boolean; id?: string; error?: string }> {
        const expiresInMinutes = data.expiresInMinutes || 15;
        const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>CineTicket — Reset Your Password</title>
</head>
<body style="margin:0;padding:0;background-color:#08090c;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f5f7fa;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#08090c;padding:32px 16px;">
        <tr>
            <td align="center">
                <table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background-color:#111318;border-radius:16px;border:1px solid #272b35;overflow:hidden;box-shadow:0 20px 40px rgba(0,0,0,0.6);">
                    <!-- Header -->
                    <tr>
                        <td style="padding:28px 32px;background:linear-gradient(135deg,#171a21,#111318);border-bottom:1px solid #272b35;">
                            <div style="font-size:22px;font-weight:800;letter-spacing:-0.5px;color:#ffffff;">
                                Cine<span style="color:#7c5cff;">Ticket</span>
                            </div>
                        </td>
                    </tr>
                    <!-- Content -->
                    <tr>
                        <td style="padding:32px;">
                            <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;color:#ffffff;line-height:1.3;">
                                Reset Your Password
                            </h1>
                            <p style="margin:0 0 20px 0;font-size:14px;color:#9ca3af;line-height:1.5;">
                                We received a request to reset the password for your CineTicket account. Click the button below to choose a new password:
                            </p>
                            
                            <!-- Button -->
                            <table width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0;">
                                <tr>
                                    <td align="center">
                                        <a href="${data.resetLink}" style="display:inline-block;width:100%;max-width:280px;padding:14px 24px;background:#7c5cff;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;border-radius:10px;text-align:center;box-sizing:border-box;">
                                            Reset Password
                                        </a>
                                    </td>
                                </tr>
                            </table>

                            <!-- Expiry notice -->
                            <div style="background:#171a21;border:1px solid #272b35;border-radius:10px;padding:14px 16px;margin-bottom:24px;font-size:13px;color:#9ca3af;line-height:1.4;">
                                ⏳ This reset link will expire in <strong>${expiresInMinutes} minutes</strong> and can only be used once.
                            </div>

                            <!-- Security Warning -->
                            <p style="margin:0;font-size:12px;color:#6b7280;line-height:1.5;">
                                🛡️ If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged and your account stays secure.
                            </p>
                        </td>
                    </tr>
                    <!-- Footer -->
                    <tr>
                        <td style="padding:20px 32px;background:#0d0e12;border-top:1px solid #272b35;text-align:center;font-size:11px;color:#6b7280;line-height:1.5;">
                            This is an automated security email from CineTicket.
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
        `.trim();

        return this.sendEmail({
            to: data.to,
            subject: '🔒 Reset Your CineTicket Password',
            html,
            text: `Reset your CineTicket password by visiting this link (expires in ${expiresInMinutes} minutes): ${data.resetLink}\n\nIf you did not request this, you can safely ignore this email.`
        });
    }
}

export const emailService = new EmailService();


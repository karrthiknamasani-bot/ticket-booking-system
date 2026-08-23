import express from 'express';
import cors from 'cors';
import path from 'path';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { testRouter } from './routes/test.js';
import { venueRouter } from './routes/venues.js';
import { eventRouter } from './routes/events.js';
import { organiserVenueRouter } from './routes/organiserVenues.js';
import { showRouter } from './routes/shows.js';
import { pricingRouter } from './routes/pricing.js';
import { holdRouter } from './routes/holds.js';
import { bookingRouter } from './routes/bookings.js';
import { paymentRouter } from './routes/payment.js';
import { waitlistRouter } from './routes/waitlists.js';
import { waitlistOfferRouter } from './routes/waitlistOffers.js';
import { analyticsRouter } from './routes/analytics.js';
import { customerEventRouter } from './routes/customerEvents.js';
import { customerShowRouter } from './routes/customerShows.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { getDashboardMetrics } from './controllers/eventController.js';
import { getAdminDashboardMetricsHandler } from './controllers/venueController.js';

export const app = express();

app.use(cors());
app.use(express.json());
app.use(requestLogger);

// Serve uploaded static files
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

app.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok' });
});

app.use('/health', healthRouter);
app.use('/auth', authRouter);

// Admin Routes
app.get('/admin/dashboard/metrics', requireAuth, requireRole('ADMIN'), getAdminDashboardMetricsHandler);
app.use('/admin/venues', venueRouter);

// Organiser Routes
app.get('/organiser/dashboard/metrics', requireAuth, requireRole('ORGANISER'), getDashboardMetrics);
app.use('/organiser/venues', organiserVenueRouter);
app.use('/organiser/events', eventRouter);
app.use('/organiser/events/:eventId', analyticsRouter);
app.use('/organiser/events/:eventId/shows', showRouter);
app.use('/organiser/events/:eventId/shows/:showId/pricing', pricingRouter);

// Customer Routes
app.use('/customer/events', customerEventRouter);
app.use('/customer/shows', customerShowRouter);
app.use('/customer/holds', holdRouter);
app.use('/customer/payments', paymentRouter);
app.use('/customer/bookings', bookingRouter);
app.use('/customer/waitlists', waitlistRouter);
app.use('/customer/waitlist-offers', waitlistOfferRouter);

if (process.env.NODE_ENV !== 'production') {
    app.use('/test', testRouter);
}

app.use(notFoundHandler);
app.use(errorHandler);

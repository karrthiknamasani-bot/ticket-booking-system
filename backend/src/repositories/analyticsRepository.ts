import { pool } from '../db/pool.js';

export class AnalyticsRepository {
    async checkEventOwnership(organiserId: string, eventId: string): Promise<boolean> {
        const res = await pool.query('SELECT organiser_id FROM Events WHERE id = $1', [eventId]);
        if (res.rowCount === 0) {
            throw new Error('NOT_FOUND: Event not found');
        }
        return res.rows[0].organiser_id === organiserId;
    }

    async getBookingSummary(eventId: string): Promise<any> {
        const summaryRes = await pool.query(`
            SELECT 
                COUNT(*)::int as total_bookings,
                COUNT(CASE WHEN b.status = 'CONFIRMED' THEN 1 END)::int as confirmed_bookings,
                COUNT(CASE WHEN b.status = 'CANCELLED' THEN 1 END)::int as cancelled_bookings
            FROM Bookings b
            JOIN Shows s ON b.show_id = s.id
            WHERE s.event_id = $1
        `, [eventId]);

        const showBreakdownRes = await pool.query(`
            SELECT 
                s.id as show_id,
                s.start_time,
                COUNT(b.id)::int as bookings_count,
                COUNT(CASE WHEN b.status = 'CONFIRMED' THEN 1 END)::int as confirmed_count,
                COUNT(CASE WHEN b.status = 'CANCELLED' THEN 1 END)::int as cancelled_count
            FROM Shows s
            LEFT JOIN Bookings b ON s.id = b.show_id
            WHERE s.event_id = $1
            GROUP BY s.id, s.start_time
            ORDER BY s.start_time ASC
        `, [eventId]);

        return {
            event_id: eventId,
            summary: summaryRes.rows[0],
            shows_breakdown: showBreakdownRes.rows
        };
    }

    async getRevenue(eventId: string): Promise<{ event_id: string, total_revenue_minor: number }> {
        const res = await pool.query(`
            SELECT COALESCE(SUM(bi.price_at_booking_minor), 0)::bigint as total_revenue
            FROM BookingItems bi
            JOIN Bookings b ON bi.booking_id = b.id
            JOIN Shows s ON b.show_id = s.id
            WHERE s.event_id = $1 AND b.status = 'CONFIRMED'
        `, [eventId]);

        return {
            event_id: eventId,
            total_revenue_minor: Number(res.rows[0].total_revenue)
        };
    }

    async getFullEventSummary(eventId: string): Promise<any> {
        const summaryRes = await pool.query(`
            SELECT 
                COUNT(DISTINCT b.id)::int as total_bookings,
                COUNT(DISTINCT CASE WHEN b.status = 'CONFIRMED' THEN b.id END)::int as confirmed_bookings,
                COUNT(DISTINCT CASE WHEN b.status = 'CANCELLED' THEN b.id END)::int as cancelled_bookings,
                COALESCE(SUM(CASE WHEN b.status = 'CONFIRMED' THEN bi.price_at_booking_minor ELSE 0 END), 0)::bigint as total_revenue_minor
            FROM Shows s
            LEFT JOIN Bookings b ON s.id = b.show_id
            LEFT JOIN BookingItems bi ON b.id = bi.booking_id
            WHERE s.event_id = $1
        `, [eventId]);

        const showsBreakdownRes = await pool.query(`
            SELECT 
                s.id as show_id,
                s.start_time,
                s.end_time,
                v.name as venue_name,
                COUNT(DISTINCT ss.id)::int as total_capacity,
                COUNT(DISTINCT CASE WHEN ss.status = 'BOOKED' THEN ss.id END)::int as booked_seats,
                COUNT(DISTINCT CASE WHEN ss.status = 'AVAILABLE' THEN ss.id END)::int as available_seats,
                COUNT(DISTINCT CASE WHEN ss.status = 'HELD' THEN ss.id END)::int as held_seats,
                COUNT(DISTINCT b.id)::int as total_bookings,
                COUNT(DISTINCT CASE WHEN b.status = 'CONFIRMED' THEN b.id END)::int as confirmed_bookings,
                COUNT(DISTINCT CASE WHEN b.status = 'CANCELLED' THEN b.id END)::int as cancelled_bookings,
                COALESCE(SUM(CASE WHEN b.status = 'CONFIRMED' THEN bi.price_at_booking_minor ELSE 0 END), 0)::bigint as revenue_minor
            FROM Shows s
            JOIN Venues v ON s.venue_id = v.id
            LEFT JOIN ShowSeats ss ON s.id = ss.show_id
            LEFT JOIN Bookings b ON s.id = b.show_id
            LEFT JOIN BookingItems bi ON b.id = bi.booking_id
            WHERE s.event_id = $1
            GROUP BY s.id, s.start_time, s.end_time, v.name
            ORDER BY s.start_time ASC
        `, [eventId]);

        return {
            event_id: eventId,
            summary: {
                total_bookings: Number(summaryRes.rows[0]?.total_bookings || 0),
                confirmed_bookings: Number(summaryRes.rows[0]?.confirmed_bookings || 0),
                cancelled_bookings: Number(summaryRes.rows[0]?.cancelled_bookings || 0),
                total_revenue_minor: Number(summaryRes.rows[0]?.total_revenue_minor || 0)
            },
            shows_breakdown: showsBreakdownRes.rows.map(r => ({
                ...r,
                total_capacity: Number(r.total_capacity || 0),
                booked_seats: Number(r.booked_seats || 0),
                available_seats: Number(r.available_seats || 0),
                held_seats: Number(r.held_seats || 0),
                total_bookings: Number(r.total_bookings || 0),
                confirmed_bookings: Number(r.confirmed_bookings || 0),
                cancelled_bookings: Number(r.cancelled_bookings || 0),
                revenue_minor: Number(r.revenue_minor || 0)
            }))
        };
    }
}

export const analyticsRepo = new AnalyticsRepository();

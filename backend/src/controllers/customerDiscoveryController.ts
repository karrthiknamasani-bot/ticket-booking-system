import { Response } from 'express';
import { pool } from '../db/pool.js';
import { AuthRequest } from '../middleware/auth.js';

export const listCustomerEvents = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const type = req.query.type as string;
        const search = req.query.search as string;

        let query = `SELECT * FROM Events WHERE status = 'PUBLISHED'`;
        const params: any[] = [];

        if (type) {
            if (type !== 'MOVIE' && type !== 'CONCERT') {
                res.status(400).json({ error: 'Type must be MOVIE or CONCERT' });
                return;
            }
            params.push(type);
            query += ` AND type = $${params.length}`;
        }

        if (search) {
            params.push(`%${search}%`);
            query += ` AND title ILIKE $${params.length}`;
        }

        query += ` ORDER BY title ASC`;

        const dbRes = await pool.query(query, params);
        res.json(dbRes.rows);
    } catch (error) {
        console.error('List Customer Events Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getCustomerEvent = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        if (!eventId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid event ID' });
            return;
        }

        const dbRes = await pool.query(
            `SELECT * FROM Events WHERE id = $1 AND status = 'PUBLISHED'`,
            [eventId]
        );

        if (dbRes.rowCount === 0) {
            res.status(404).json({ error: 'Event not found' });
            return;
        }

        res.json(dbRes.rows[0]);
    } catch (error) {
        console.error('Get Customer Event Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const listCustomerEventShows = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const requestedDate = req.query.date as string | undefined;

        if (!eventId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid event ID' });
            return;
        }

        const eventCheck = await pool.query('SELECT status FROM Events WHERE id = $1', [eventId]);
        if (eventCheck.rowCount === 0 || eventCheck.rows[0].status !== 'PUBLISHED') {
            res.status(404).json({ error: 'Event not found or unpublished' });
            return;
        }

        let query = `
            SELECT 
                s.id,
                s.event_id,
                s.venue_id,
                s.start_time,
                s.end_time,
                s.booking_ends_at,
                s.status as show_status,
                v.name as venue_name,
                COALESCE(
                    (
                        SELECT MIN(sp.price_minor) 
                        FROM ShowPricing sp 
                        WHERE sp.show_id = s.id AND sp.price_minor > 0
                    ),
                    0
                ) as starting_price_minor,
                COUNT(ss.id) FILTER (WHERE ss.status = 'AVAILABLE')::int as available_seats_count,
                COUNT(ss.id)::int as total_seats_count
            FROM Shows s
            JOIN Venues v ON s.venue_id = v.id
            JOIN Events e ON s.event_id = e.id
            LEFT JOIN ShowSeats ss ON ss.show_id = s.id
            WHERE s.event_id = $1 
              AND e.status = 'PUBLISHED'
              AND v.is_archived = false
              AND (s.status = 'SCHEDULED' OR s.status IS NULL)
        `;

        const params: any[] = [eventId];

        if (requestedDate) {
            params.push(requestedDate);
            query += ` AND (s.start_time::date = $2::date OR DATE(s.start_time AT TIME ZONE 'UTC') = $2::date)`;
        }

        query += `
            GROUP BY s.id, v.id
            ORDER BY s.start_time ASC
        `;

        const dbRes = await pool.query(query, params);
        res.json(dbRes.rows);
    } catch (error) {
        console.error('List Customer Shows Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const listCustomerEventTheatres = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const eventId = req.params.eventId as string;
        const requestedDate = req.query.date as string | undefined;

        if (!eventId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid event ID' });
            return;
        }

        const eventCheck = await pool.query('SELECT status FROM Events WHERE id = $1', [eventId]);
        if (eventCheck.rowCount === 0 || eventCheck.rows[0].status !== 'PUBLISHED') {
            res.status(404).json({ error: 'Event not found or unpublished' });
            return;
        }

        // 1. Fetch available dates for scheduled shows only
        const datesRes = await pool.query(`
            SELECT DISTINCT (s.start_time::date)::text as show_date
            FROM Shows s
            JOIN Venues v ON s.venue_id = v.id
            WHERE s.event_id = $1 AND v.is_archived = false AND (s.status = 'SCHEDULED' OR s.status IS NULL)
            ORDER BY show_date ASC
        `, [eventId]);

        const availableDates = datesRes.rows.map(r => r.show_date);

        // 2. Fetch scheduled shows with starting price & seat availability
        let query = `
            SELECT 
                s.id,
                s.event_id,
                s.venue_id,
                s.start_time,
                s.end_time,
                s.booking_ends_at,
                s.status as show_status,
                v.name as venue_name,
                COALESCE(
                    (
                        SELECT MIN(sp.price_minor) 
                        FROM ShowPricing sp 
                        WHERE sp.show_id = s.id AND sp.price_minor > 0
                    ),
                    0
                ) as starting_price_minor,
                COUNT(ss.id) FILTER (WHERE ss.status = 'AVAILABLE')::int as available_seats_count,
                COUNT(ss.id)::int as total_seats_count
            FROM Shows s
            JOIN Venues v ON s.venue_id = v.id
            JOIN Events e ON s.event_id = e.id
            LEFT JOIN ShowSeats ss ON ss.show_id = s.id
            WHERE s.event_id = $1 
              AND e.status = 'PUBLISHED'
              AND v.is_archived = false
              AND (s.status = 'SCHEDULED' OR s.status IS NULL)
        `;

        const params: any[] = [eventId];

        if (requestedDate) {
            params.push(requestedDate);
            query += ` AND (s.start_time::date = $2::date OR DATE(s.start_time AT TIME ZONE 'UTC') = $2::date)`;
        }

        query += `
            GROUP BY s.id, v.id
            ORDER BY v.name ASC, s.start_time ASC
        `;

        const showsRes = await pool.query(query, params);

        // 3. Group shows by venue
        const venueMap = new Map<string, { venue: any; shows: any[] }>();

        for (const row of showsRes.rows) {
            if (!venueMap.has(row.venue_id)) {
                venueMap.set(row.venue_id, {
                    venue: {
                        id: row.venue_id,
                        name: row.venue_name,
                        capacity: Number(row.total_seats_count)
                    },
                    shows: []
                });
            }

            const isSoldOut = row.total_seats_count > 0 && row.available_seats_count === 0;
            const isBookingEnded = new Date(row.booking_ends_at).getTime() <= Date.now();

            venueMap.get(row.venue_id)!.shows.push({
                id: row.id,
                event_id: row.event_id,
                venue_id: row.venue_id,
                start_time: row.start_time,
                end_time: row.end_time,
                booking_ends_at: row.booking_ends_at,
                starting_price_minor: Number(row.starting_price_minor),
                available_seats_count: Number(row.available_seats_count),
                total_seats_count: Number(row.total_seats_count),
                is_sold_out: isSoldOut,
                is_booking_ended: isBookingEnded
            });
        }

        res.json({
            available_dates: availableDates,
            selected_date: requestedDate || (availableDates[0] || null),
            theatres: Array.from(venueMap.values())
        });
    } catch (error) {
        console.error('List Customer Theatres Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getCustomerShow = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const showId = req.params.showId as string;
        if (!showId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid show ID' });
            return;
        }

        const dbRes = await pool.query(`
            SELECT s.*, v.name as venue_name, e.title as event_title, e.poster_url as event_poster_url
            FROM Shows s
            JOIN Venues v ON s.venue_id = v.id
            JOIN Events e ON s.event_id = e.id
            WHERE s.id = $1 AND e.status = 'PUBLISHED'
        `, [showId]);

        if (dbRes.rowCount === 0) {
            res.status(404).json({ error: 'Show not found' });
            return;
        }

        res.json(dbRes.rows[0]);
    } catch (error) {
        console.error('Get Customer Show Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getCustomerShowSeats = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const showId = req.params.showId as string;
        if (!showId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid show ID' });
            return;
        }

        const showCheck = await pool.query(`
            SELECT s.id FROM Shows s
            JOIN Events e ON s.event_id = e.id
            WHERE s.id = $1 AND e.status = 'PUBLISHED'
        `, [showId]);

        if (showCheck.rowCount === 0) {
            res.status(404).json({ error: 'Show not found' });
            return;
        }

        const seatsRes = await pool.query(`
            SELECT 
                ss.id, 
                ss.show_id, 
                ss.venue_seat_id, 
                ss.venue_id, 
                ss.status,
                vs.row as row_label, 
                vs.col as seat_number,
                vs.row,
                vs.col,
                sc.id as category_id,
                sc.name as category_name, 
                COALESCE(sp_row.price_minor, sp_cat.price_minor, 0)::int as price_minor
            FROM ShowSeats ss
            JOIN VenueSeats vs ON ss.venue_seat_id = vs.id
            JOIN SeatCategories sc ON vs.category_id = sc.id
            LEFT JOIN ShowPricing sp_row ON sp_row.show_id = ss.show_id AND sp_row.category_id = vs.category_id AND sp_row.row_label = vs.row
            LEFT JOIN ShowPricing sp_cat ON sp_cat.show_id = ss.show_id AND sp_cat.category_id = vs.category_id AND sp_cat.row_label IS NULL
            WHERE ss.show_id = $1
            ORDER BY vs.row, vs.col
        `, [showId]);

        res.json(seatsRes.rows);
    } catch (error) {
        console.error('Get Customer Show Seats Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getCustomerShowPricing = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const showId = req.params.showId as string;
        if (!showId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid show ID' });
            return;
        }

        const showCheck = await pool.query(`
            SELECT s.id FROM Shows s
            JOIN Events e ON s.event_id = e.id
            WHERE s.id = $1 AND e.status = 'PUBLISHED'
        `, [showId]);

        if (showCheck.rowCount === 0) {
            res.status(404).json({ error: 'Show not found' });
            return;
        }

        const pricingRes = await pool.query(`
            SELECT sp.id, sp.show_id, sp.category_id, sp.row_label, sp.price_minor, sc.name as category_name
            FROM ShowPricing sp
            JOIN SeatCategories sc ON sp.category_id = sc.id
            WHERE sp.show_id = $1
            ORDER BY sp.row_label NULLS FIRST, sp.created_at ASC
        `, [showId]);

        res.json(pricingRes.rows);
    } catch (error) {
        console.error('Get Customer Show Pricing Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

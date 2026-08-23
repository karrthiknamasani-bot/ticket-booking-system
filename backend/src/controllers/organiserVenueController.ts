import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { pool } from '../db/pool.js';

export const listOrganiserVenues = async (_req: AuthRequest, res: Response): Promise<void> => {
    try {
        const venuesRes = await pool.query(`
            SELECT v.id, v.name, v.created_at,
                   COUNT(vs.id)::int as total_capacity
            FROM Venues v
            LEFT JOIN VenueSeats vs ON v.id = vs.venue_id
            WHERE v.is_archived = false
            GROUP BY v.id
            ORDER BY v.name ASC
        `);

        const categoriesRes = await pool.query(`
            SELECT sc.id, sc.venue_id, sc.name, COUNT(vs.id)::int as seat_count
            FROM SeatCategories sc
            LEFT JOIN VenueSeats vs ON sc.id = vs.category_id
            GROUP BY sc.id
            ORDER BY sc.name ASC
        `);

        const venues = venuesRes.rows.map(venue => {
            const categories = categoriesRes.rows.filter(c => c.venue_id === venue.id);
            return {
                id: venue.id,
                name: venue.name,
                total_capacity: Number(venue.total_capacity || 0),
                categories: categories.map(c => ({
                    id: c.id,
                    name: c.name,
                    seat_count: Number(c.seat_count || 0)
                }))
            };
        });

        res.json(venues);
    } catch (error) {
        console.error('List Organiser Venues Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

export const getOrganiserVenue = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const venueId = req.params.venueId as string;
        if (!venueId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
            res.status(400).json({ error: 'Invalid venue ID' });
            return;
        }

        const venueRes = await pool.query(`
            SELECT v.id, v.name, v.created_at, COUNT(vs.id)::int as total_capacity
            FROM Venues v
            LEFT JOIN VenueSeats vs ON v.id = vs.venue_id
            WHERE v.id = $1 AND v.is_archived = false
            GROUP BY v.id
        `, [venueId]);

        if (venueRes.rowCount === 0) {
            res.status(404).json({ error: 'Venue not found' });
            return;
        }

        const categoriesRes = await pool.query(`
            SELECT sc.id, sc.name, COUNT(vs.id)::int as seat_count
            FROM SeatCategories sc
            LEFT JOIN VenueSeats vs ON sc.id = vs.category_id
            WHERE sc.venue_id = $1
            GROUP BY sc.id
            ORDER BY sc.name ASC
        `, [venueId]);

        const seatsRes = await pool.query(`
            SELECT vs.id, vs.row, vs.col, vs.category_id, sc.name as category_name
            FROM VenueSeats vs
            JOIN SeatCategories sc ON vs.category_id = sc.id
            WHERE vs.venue_id = $1
            ORDER BY vs.row, vs.col
        `, [venueId]);

        res.json({
            id: venueRes.rows[0].id,
            name: venueRes.rows[0].name,
            total_capacity: Number(venueRes.rows[0].total_capacity || 0),
            categories: categoriesRes.rows.map(c => ({
                id: c.id,
                name: c.name,
                seat_count: Number(c.seat_count || 0)
            })),
            seats: seatsRes.rows
        });
    } catch (error) {
        console.error('Get Organiser Venue Error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

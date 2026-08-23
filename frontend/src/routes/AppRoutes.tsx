import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { Login } from '../pages/Login';
import { Register } from '../pages/Register';
import { ForgotPassword } from '../pages/ForgotPassword';
import { ResetPassword } from '../pages/ResetPassword';
import { OrganiserLogin } from '../pages/OrganiserLogin';
import { AdminLogin } from '../pages/AdminLogin';
import { CustomerHome } from '../pages/CustomerHome';
import { EventDetails } from '../pages/EventDetails';
import { ShowDetails } from '../pages/ShowDetails';
import { SeatSelection } from '../pages/SeatSelection';
import { Checkout } from '../pages/Checkout';
import { BookingConfirmation } from '../pages/BookingConfirmation';
import { TicketViewer } from '../pages/TicketViewer';
import { MyBookings } from '../pages/MyBookings';
import { OrganiserDashboard } from '../pages/organiser/OrganiserDashboard';
import { OrganiserEventsList } from '../pages/organiser/OrganiserEventsList';
import { OrganiserCreateEvent } from '../pages/organiser/OrganiserCreateEvent';
import { OrganiserEventDetails } from '../pages/organiser/OrganiserEventDetails';
import { OrganiserManageShows } from '../pages/organiser/OrganiserManageShows';
import { AdminDashboard } from '../pages/admin/AdminDashboard';
import { AdminVenuesList } from '../pages/admin/AdminVenuesList';
import { AdminCreateVenue } from '../pages/admin/AdminCreateVenue';
import { AdminVenueDetails } from '../pages/admin/AdminVenueDetails';
import { AdminVenueLayout } from '../pages/admin/AdminVenueLayout';
import { NotFound } from '../pages/NotFound';
import { ProtectedRoute } from '../auth/ProtectedRoute';

export const AppRoutes: React.FC = () => {
    return (
        <Routes>
            {/* Public Authentication Routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/organiser/login" element={<OrganiserLogin />} />
            <Route path="/admin/login" element={<AdminLogin />} />

            {/* Customer Workspace */}
            <Route
                path="/"
                element={
                    <ProtectedRoute allowedRole="CUSTOMER">
                        <CustomerHome />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/events/:eventId"
                element={
                    <ProtectedRoute allowedRole="CUSTOMER">
                        <EventDetails />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/shows/:showId"
                element={
                    <ProtectedRoute allowedRole="CUSTOMER">
                        <ShowDetails />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/shows/:showId/seats"
                element={
                    <ProtectedRoute allowedRole="CUSTOMER">
                        <SeatSelection />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/shows/:showId/checkout"
                element={
                    <ProtectedRoute allowedRole="CUSTOMER">
                        <Checkout />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/bookings"
                element={
                    <ProtectedRoute allowedRole="CUSTOMER">
                        <MyBookings />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/bookings/:bookingId/confirmation"
                element={
                    <ProtectedRoute allowedRole="CUSTOMER">
                        <BookingConfirmation />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/bookings/:bookingId/ticket"
                element={
                    <ProtectedRoute allowedRole="CUSTOMER">
                        <TicketViewer />
                    </ProtectedRoute>
                }
            />

            {/* Organiser Workspace */}
            <Route
                path="/organiser"
                element={
                    <ProtectedRoute allowedRole="ORGANISER">
                        <OrganiserDashboard />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/organiser/events"
                element={
                    <ProtectedRoute allowedRole="ORGANISER">
                        <OrganiserEventsList />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/organiser/events/new"
                element={
                    <ProtectedRoute allowedRole="ORGANISER">
                        <OrganiserCreateEvent />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/organiser/events/:eventId"
                element={
                    <ProtectedRoute allowedRole="ORGANISER">
                        <OrganiserEventDetails />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/organiser/events/:eventId/shows"
                element={
                    <ProtectedRoute allowedRole="ORGANISER">
                        <OrganiserManageShows />
                    </ProtectedRoute>
                }
            />

            {/* Admin Workspace */}
            <Route
                path="/admin"
                element={
                    <ProtectedRoute allowedRole="ADMIN">
                        <AdminDashboard />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/admin/venues"
                element={
                    <ProtectedRoute allowedRole="ADMIN">
                        <AdminVenuesList />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/admin/venues/new"
                element={
                    <ProtectedRoute allowedRole="ADMIN">
                        <AdminCreateVenue />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/admin/venues/:venueId"
                element={
                    <ProtectedRoute allowedRole="ADMIN">
                        <AdminVenueDetails />
                    </ProtectedRoute>
                }
            />
            <Route
                path="/admin/venues/:venueId/layout"
                element={
                    <ProtectedRoute allowedRole="ADMIN">
                        <AdminVenueLayout />
                    </ProtectedRoute>
                }
            />

            {/* 404 Catch-All */}
            <Route path="*" element={<NotFound />} />
        </Routes>
    );
};

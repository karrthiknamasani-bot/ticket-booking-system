-- Migration 005: Remove poster_url column from Events table
ALTER TABLE Events DROP COLUMN IF EXISTS poster_url;

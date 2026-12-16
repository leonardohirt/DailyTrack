-- Migration 001: Evolução do schema (Perfil, Músicas e Registros)
-- Execute no SQL Editor do Supabase (https://supabase.com/dashboard)

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS avatar_url text;

ALTER TABLE musics
  ADD COLUMN IF NOT EXISTS album text,
  ADD COLUMN IF NOT EXISTS spotify_id text,
  ADD COLUMN IF NOT EXISTS external_url text;

ALTER TABLE records
  ADD COLUMN IF NOT EXISTS avaliacao integer,
  ADD COLUMN IF NOT EXISTS tags text[];

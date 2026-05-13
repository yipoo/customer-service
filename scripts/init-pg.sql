-- pgcrypto for field-level encryption + UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- pg_trgm for full-text/fuzzy search on names + content
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- pgvector for RAG embeddings
CREATE EXTENSION IF NOT EXISTS "vector";

-- citext for case-insensitive emails
CREATE EXTENSION IF NOT EXISTS "citext";

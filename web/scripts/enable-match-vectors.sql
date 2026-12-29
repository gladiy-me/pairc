-- Optional. Run on a PostgreSQL host with pgvector support before opting in.
create extension if not exists vector;
create table if not exists match_vectors (
  profile_id text primary key references profiles(id) on delete cascade,
  rev integer not null,
  offer vector(1536) not null,
  seek vector(1536) not null
);
create index if not exists match_vectors_offer on match_vectors using hnsw (offer vector_cosine_ops);

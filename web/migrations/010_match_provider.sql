alter table proposals add column if not exists provider_a text not null default '';
alter table proposals add column if not exists provider_b text not null default '';
alter table oauth_grants add column if not exists resource text not null default '';

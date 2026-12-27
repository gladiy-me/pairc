alter table profiles add column if not exists circle_address text not null default '';
alter table profiles add column if not exists circle_request_id text;

alter table proposals add column if not exists agent_accepted boolean not null default true;
alter table proposals add column if not exists overrode_agent boolean not null default false;
alter table proposals add column if not exists dispute_status text not null default '';

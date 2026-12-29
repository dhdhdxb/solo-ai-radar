alter table tools add column if not exists is_must_see integer not null default 0;
alter table tools add column if not exists must_see_reason text not null default '';

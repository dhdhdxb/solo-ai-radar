alter table tools add column if not exists sources_json text not null default '[]';
alter table tools add column if not exists editor_score_json text not null default '';

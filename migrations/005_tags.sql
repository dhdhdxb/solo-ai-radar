alter table tools add column if not exists tags_json text not null default '[]';

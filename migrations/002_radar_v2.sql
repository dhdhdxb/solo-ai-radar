create table if not exists tools (
  id text primary key,
  name text not null,
  url text not null,
  source_url text not null,
  source text not null,
  license text not null,
  category text not null,
  summary text not null,
  pricing text,
  pricing_kind text not null default 'freemium',
  is_free integer not null default 0,
  is_agent integer not null default 0,
  is_major_update integer not null default 0,
  alternatives text,
  stars integer,
  heat double precision not null default 0,
  language text,
  meta text not null default '',
  published_at text,
  first_seen_at text not null,
  last_seen_at text not null,
  updated_at text not null,
  collected_at text not null,
  data_origin text not null,
  is_seed integer not null default 0,
  curated integer not null default 0,
  score_total double precision,
  score_value double precision,
  score_growth double precision,
  score_solo double precision,
  score_cross double precision,
  score_innovation double precision,
  score_price double precision,
  score_ease double precision,
  growth_velocity double precision,
  growth_basis text
);

create table if not exists heat_snapshots (
  id bigserial primary key,
  tool_id text not null references tools(id) on delete cascade,
  recorded_at text not null,
  platform text not null,
  raw_heat double precision not null,
  normalized_heat double precision not null,
  stars integer
);

create index if not exists heat_snapshots_tool_time on heat_snapshots (tool_id, recorded_at);

create table if not exists collect_runs (
  id bigserial primary key,
  started_at text not null,
  finished_at text,
  status text not null,
  trigger text,
  added integer not null default 0,
  updated integer not null default 0,
  total integer not null default 0,
  sources_json text,
  errors_json text,
  message text
);

create table if not exists meta (
  key text primary key,
  value text not null
);
